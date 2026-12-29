import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import {
  fetchStalwartJmapMessages,
  updateStalwartJmapMessage,
} from "@/lib/stalwart";

async function ensureMailboxPrivacyAccess(mailboxEmail: string): Promise<NextResponse | null> {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  const clean = mailboxEmail.trim().toLowerCase();
  if (!clean || clean === "all") {
    if (session.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
    }
    return null;
  }
  if (session.role === "SUPER_ADMIN") {
    const domainName = clean.split("@")[1];
    if (!domainName) return null;
    try {
      const [dom, mbx] = await Promise.all([
        prisma.domain.findUnique({ where: { name: domainName } }),
        prisma.mailbox.findUnique({ where: { email: clean }, select: { role: true } }),
      ]);
      const isInternal = Boolean((dom as { isInternal?: boolean } | null)?.isInternal);
      const isPayingClient = mbx?.role === "PAYING_CLIENT";
      // Sigilo do cliente pagante: bloqueia se for PAYING_CLIENT e o domínio não for interno
      if (isPayingClient && !isInternal) {
        return NextResponse.json(
          {
            error:
              "Sigilo do cliente pagante: esta caixa está oculta do Webmail Admin.",
          },
          { status: 403 }
        );
      }
    } catch {
      // ignora se o schema local ainda não tiver a coluna
    }
    return null;
  }
  const allowed = (session.allowedMailboxes || []).map((e) => e.toLowerCase());
  if (!allowed.includes(clean)) {
    return NextResponse.json({ error: "Acesso negado a esta caixa." }, { status: 403 });
  }
  return null;
}

function formatTimeLabel(date: Date): string {
  const now = new Date();
  const sameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
  if (sameDay) {
    return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mailbox = (searchParams.get("mailbox") || "").trim().toLowerCase();
  const folder = searchParams.get("folder") || "inbox";
  const label = searchParams.get("label") || "";
  const q = (searchParams.get("q") || "").toLowerCase();

  const accessError = await ensureMailboxPrivacyAccess(mailbox);
  if (accessError) return accessError;

  try {
    // 1. Busca mensagens ao vivo direto do Stalwart via JMAP (Entrada, Spam, Lixeira, etc.)
    const liveJmap =
      mailbox && mailbox !== "all"
        ? await fetchStalwartJmapMessages(mailbox, 80).catch(() => [])
        : [];

    // 2. Busca mensagens salvas no PostgreSQL (enviados pelo Webmail/API + reações/labels)
    const dbMessages = await prisma.webmailMessage.findMany({
      where: {
        ...(mailbox && mailbox !== "all" ? { mailbox } : {}),
      },
      orderBy: { receivedAt: "desc" },
      take: 150,
    });

    const mappedJmap = liveJmap.map((m) => ({
      ...m,
      reactions: {} as Record<string, number>,
      timeLabel: formatTimeLabel(new Date(m.receivedAt)),
    }));

    const mappedDb = dbMessages.map((m) => ({
      id: m.id,
      mailbox: m.mailbox,
      folder: m.folder,
      labels: m.labels,
      fromName: m.fromName,
      fromEmail: m.fromEmail,
      toEmail: m.toEmail,
      subject: m.subject,
      preview: m.preview,
      htmlBody: m.htmlBody,
      unread: m.unread,
      starred: m.starred,
      hasAttachments: m.hasAttachments,
      attachments:
        (m.attachments as { name: string; size: string; type: string }[] | null) || undefined,
      reactions: (m.reactions as Record<string, number> | null) || {},
      receivedAt: m.receivedAt.toISOString(),
      timeLabel: formatTimeLabel(m.receivedAt),
    }));

    // Mescla JMAP ao vivo + DB local (evitando duplicar enviados)
    const combined = [...mappedJmap, ...mappedDb].sort(
      (a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime()
    );

    let items = combined;

    if (label) {
      items = items.filter((m) => m.labels.includes(label));
    } else if (folder === "starred") {
      items = items.filter((m) => m.starred);
    } else if (folder !== "all") {
      items = items.filter((m) => m.folder === folder);
    }

    if (q) {
      items = items.filter(
        (m) =>
          m.subject.toLowerCase().includes(q) ||
          m.fromName.toLowerCase().includes(q) ||
          m.fromEmail.toLowerCase().includes(q) ||
          m.preview.toLowerCase().includes(q)
      );
    }

    return NextResponse.json({
      total: items.length,
      mailbox: mailbox || "all",
      folder,
      label: label || null,
      messages: items,
    });
  } catch {
    const store = getStore();
    let items = store.messages;

    if (mailbox && mailbox !== "all") {
      items = items.filter((m) => m.mailbox === mailbox);
    }

    if (label) {
      items = items.filter((m) => m.labels.includes(label));
    } else if (folder === "starred") {
      items = items.filter((m) => m.starred);
    } else if (folder !== "all") {
      items = items.filter((m) => m.folder === folder);
    }

    if (q) {
      items = items.filter(
        (m) =>
          m.subject.toLowerCase().includes(q) ||
          m.fromName.toLowerCase().includes(q) ||
          m.fromEmail.toLowerCase().includes(q) ||
          m.preview.toLowerCase().includes(q)
      );
    }

    return NextResponse.json({
      total: items.length,
      mailbox: mailbox || "all",
      folder,
      label: label || null,
      messages: items,
    });
  }
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  const { id, unread, starred, folder, labels, reactions } = body;

  if (!id) {
    return NextResponse.json({ error: "ID obrigatório" }, { status: 400 });
  }

  try {
    const existing = !String(id).startsWith("jmap_")
      ? await prisma.webmailMessage.findUnique({ where: { id }, select: { mailbox: true } })
      : null;
    if (existing?.mailbox) {
      const accessError = await ensureMailboxPrivacyAccess(existing.mailbox);
      if (accessError) return accessError;
    }
  } catch {
    // segue fluxo
  }

  // Se for mensagem ao vivo do Stalwart JMAP, atualiza direto no Stalwart!
  if (String(id).startsWith("jmap_")) {
    await updateStalwartJmapMessage(String(id), { unread, starred, folder });
    return NextResponse.json({ updated: true, id });
  }

  try {
    const updated = await prisma.webmailMessage.update({
      where: { id },
      data: {
        ...(typeof unread === "boolean" ? { unread } : {}),
        ...(typeof starred === "boolean" ? { starred } : {}),
        ...(folder ? { folder } : {}),
        ...(Array.isArray(labels) ? { labels } : {}),
        ...(reactions && typeof reactions === "object" ? { reactions } : {}),
      },
    });

    return NextResponse.json({
      message: {
        ...updated,
        receivedAt: updated.receivedAt.toISOString(),
        timeLabel: formatTimeLabel(updated.receivedAt),
      },
    });
  } catch {
    const store = getStore();
    const msg = store.messages.find((m) => m.id === id);
    if (!msg) {
      return NextResponse.json({ error: "Mensagem não encontrada" }, { status: 404 });
    }
    if (typeof unread === "boolean") msg.unread = unread;
    if (typeof starred === "boolean") msg.starred = starred;
    if (folder) msg.folder = folder;
    if (Array.isArray(labels)) msg.labels = labels;
    return NextResponse.json({ message: msg });
  }
}
