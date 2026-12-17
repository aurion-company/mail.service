import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { processRunningCampaigns } from "@/lib/queue-worker";
import { validateRecipientBatch } from "@/lib/bounce-guard";

function parseRecipients(raw: string): { email: string; name: string | null }[] {
  const seen = new Set<string>();
  const result: { email: string; name: string | null }[] = [];

  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    // Suporta: "email@dom.com", "email@dom.com, Nome", "Nome <email@dom.com>", ou vários separados por vírgula/ponto-e-vírgula
    const parts = line.split(/[;,]/).map((p) => p.trim()).filter(Boolean);
    if (parts.length === 2 && parts[0].includes("@") && !parts[1].includes("@")) {
      const email = parts[0].toLowerCase();
      if (!seen.has(email) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        seen.add(email);
        result.push({ email, name: parts[1] });
      }
      continue;
    }
    if (parts.length === 2 && parts[1].includes("@") && !parts[0].includes("@")) {
      const email = parts[1].toLowerCase();
      if (!seen.has(email) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        seen.add(email);
        result.push({ email, name: parts[0] });
      }
      continue;
    }

    for (const token of parts) {
      const angleMatch = token.match(/^(.*)<([^>]+)>$/);
      if (angleMatch) {
        const name = angleMatch[1].trim().replace(/^["']|["']$/g, "") || null;
        const email = angleMatch[2].trim().toLowerCase();
        if (!seen.has(email) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          seen.add(email);
          result.push({ email, name });
        }
      } else {
        const email = token.toLowerCase();
        if (!seen.has(email) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          seen.add(email);
          result.push({ email, name: null });
        }
      }
    }
  }

  return result;
}

export async function GET() {
  const session = await getServerSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }

  try {
    const campaigns = await prisma.campaign.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({
      campaigns: campaigns.map((c) => ({
        ...c,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
    });
  } catch {
    return NextResponse.json({ campaigns: [] });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }

  const body = await req.json();
  const name = String(body.name || "").trim();
  const fromEmail = String(body.fromEmail || "").trim().toLowerCase();
  const replyTo = body.replyTo ? String(body.replyTo).trim() : null;
  const subject = String(body.subject || "").trim();
  const htmlBody = String(body.htmlBody || "").trim();
  const ratePerMin = Math.max(5, Math.min(Number(body.ratePerMin) || 30, 120));
  const startNow = body.startNow !== false;
  const unsubscribeUrl = body.unsubscribeUrl ? String(body.unsubscribeUrl).trim() : null;
  const rawRecipients = String(body.recipientsText || "");

  if (!name || !fromEmail || !subject || !htmlBody) {
    return NextResponse.json(
      { error: "Preencha nome, remetente, assunto e conteúdo HTML da campanha." },
      { status: 400 }
    );
  }

  const parsed = parseRecipients(rawRecipients);
  if (parsed.length === 0) {
    return NextResponse.json(
      { error: "Nenhum endereço de e-mail válido encontrado na lista." },
      { status: 400 }
    );
  }

  // Validador Anti-Bounce em lote (sintaxe, typo, descartável, Lista de Supressão, DNS MX)
  const { valid: validRecipients, blocked } = await validateRecipientBatch(parsed);
  if (validRecipients.length === 0) {
    return NextResponse.json(
      {
        error: `Todos os ${parsed.length} e-mails da lista foram bloqueados pelo Anti-Bounce (MX inválido, descartáveis ou na Lista de Supressão).`,
        blockedCount: blocked.length,
        blockedSample: blocked.slice(0, 10),
      },
      { status: 422 }
    );
  }

  const created = await prisma.campaign.create({
    data: {
      name,
      fromEmail,
      replyTo,
      subject,
      htmlBody,
      status: startNow ? "RUNNING" : "PAUSED",
      ratePerMin,
      unsubscribeUrl,
      totalCount: validRecipients.length,
    },
  });

  // Insere destinatários válidos em lotes de 500 para suportar 1.000 / 5.000 / 10.000 sem travar
  const CHUNK = 500;
  for (let i = 0; i < validRecipients.length; i += CHUNK) {
    const slice = validRecipients.slice(i, i + CHUNK);
    await prisma.campaignRecipient.createMany({
      data: slice.map((r) => ({
        campaignId: created.id,
        email: r.email,
        name: r.name,
        status: "PENDING",
      })),
    });
  }

  await recordAuditLog({
    actor: session.email,
    action: "CAMPAIGN_CREATED",
    entity: "system",
    target: `${name} (${validRecipients.length} válidos, ${blocked.length} bloqueados)`,
    details: {
      campaignId: created.id,
      fromEmail,
      ratePerMin,
      totalCount: validRecipients.length,
      blockedByAntiBounce: blocked.length,
    },
  });

  // Se marcada para iniciar agora, já dispara o primeiro lote em background sem travar a resposta
  if (startNow) {
    processRunningCampaigns(created.id).catch(() => {});
  }

  return NextResponse.json(
    {
      campaign: {
        ...created,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      },
      antiBounce: {
        totalParsed: parsed.length,
        validCount: validRecipients.length,
        blockedCount: blocked.length,
        blockedSample: blocked.slice(0, 10),
      },
    },
    { status: 201 }
  );
}

export async function PATCH(req: NextRequest) {
  const session = await getServerSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }

  const body = await req.json();
  const id = String(body.id || "").trim();
  const action = String(body.action || "").trim(); // pause | resume | cancel | tick

  if (!id) {
    return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  }

  if (action === "tick") {
    const result = await processRunningCampaigns(id);
    const updated = await prisma.campaign.findUnique({ where: { id } });
    return NextResponse.json({ result, campaign: updated });
  }

  const nextStatus =
    action === "pause"
      ? "PAUSED"
      : action === "resume"
      ? "RUNNING"
      : action === "cancel"
      ? "CANCELLED"
      : null;

  if (!nextStatus) {
    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  }

  const updated = await prisma.campaign.update({
    where: { id },
    data: { status: nextStatus },
  });

  await recordAuditLog({
    actor: session.email,
    action: "CAMPAIGN_STATUS_UPDATED",
    entity: "system",
    target: `${updated.name} → ${nextStatus}`,
    details: { campaignId: id, status: nextStatus },
  });

  if (nextStatus === "RUNNING") {
    processRunningCampaigns(id).catch(() => {});
  }

  return NextResponse.json({ campaign: updated });
}

export async function DELETE(req: NextRequest) {
  const session = await getServerSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id") || "";
  if (!id) {
    return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  }

  const deleted = await prisma.campaign.delete({ where: { id } });
  await recordAuditLog({
    actor: session.email,
    action: "CAMPAIGN_DELETED",
    entity: "system",
    target: deleted.name,
    details: { id },
  });

  return NextResponse.json({ deleted: true });
}
