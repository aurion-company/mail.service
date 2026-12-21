import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const body = await req.json();
  const mailboxEmail = String(body.mailboxEmail || session.email || "").trim().toLowerCase();

  const filters = await prisma.mailFilter.findMany({
    where: { mailboxEmail, active: true },
  });

  if (filters.length === 0) {
    return NextResponse.json({ matched: 0, message: "Nenhum filtro ativo para aplicar." });
  }

  const messages = await prisma.webmailMessage.findMany({
    where: { mailbox: mailboxEmail },
  });

  let matched = 0;

  for (const msg of messages) {
    for (const f of filters) {
      const fromOk =
        !f.matchFrom ||
        msg.fromEmail.toLowerCase().includes(f.matchFrom.toLowerCase()) ||
        msg.fromName.toLowerCase().includes(f.matchFrom.toLowerCase());
      const subjectOk =
        !f.matchSubject ||
        msg.subject.toLowerCase().includes(f.matchSubject.toLowerCase());

      if (!fromOk || !subjectOk) continue;

      matched += 1;
      const nextLabels =
        f.actionLabel && !msg.labels.includes(f.actionLabel)
          ? [...msg.labels, f.actionLabel]
          : msg.labels;

      await prisma.webmailMessage.update({
        where: { id: msg.id },
        data: {
          ...(f.actionDelete
            ? { folder: "trash" }
            : f.actionArchive
            ? { folder: "archived" }
            : {}),
          ...(f.actionMarkRead ? { unread: false } : {}),
          ...(f.actionStar ? { starred: true } : {}),
          ...(f.actionLabel ? { labels: nextLabels } : {}),
        },
      });
      break;
    }
  }

  return NextResponse.json({
    matched,
    totalScanned: messages.length,
    message:
      matched > 0
        ? `${matched} mensagem(ns) organizadas pelas suas regras!`
        : "Nenhuma mensagem correspondeu aos filtros ativos.",
  });
}
