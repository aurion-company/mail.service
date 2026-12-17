import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { sendViaStalwartSmtp } from "@/lib/smtp";
import { recordAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }

  const body = await req.json();
  const id = String(body.id || "").trim();
  const overrideFrom = body.from ? String(body.from).trim() : null;

  if (!id) {
    return NextResponse.json({ error: "ID do log obrigatório." }, { status: 400 });
  }

  const log = await prisma.emailLog.findUnique({ where: { id } });
  if (!log) {
    return NextResponse.json({ error: "Registro de disparo não encontrado." }, { status: 404 });
  }

  const smtpDefaultUser = (process.env.STALWART_SMTP_USER || "").trim();
  const fromEmail = overrideFrom || smtpDefaultUser || log.fromEmail;

  const smtpRes = await sendViaStalwartSmtp({
    from: fromEmail,
    to: log.toEmail,
    subject: log.subject,
    html: log.htmlBody || `<p>${log.textBody || ""}</p>`,
    text: log.textBody || undefined,
  });

  const updated = await prisma.emailLog.update({
    where: { id },
    data: {
      fromEmail,
      status: smtpRes.sent ? "SENT" : "FAILED",
      attempts: log.attempts + 1,
      messageId: smtpRes.messageId || log.messageId,
      errorMsg: smtpRes.sent ? null : smtpRes.error || "Falha ao reenviar via SMTP",
    },
  });

  await recordAuditLog({
    actor: session.email,
    action: "EMAIL_RETRY",
    entity: "system",
    target: `${log.toEmail} (${updated.status})`,
    details: { logId: id, fromEmail, sent: smtpRes.sent, error: smtpRes.error || null },
  });

  return NextResponse.json({
    sent: smtpRes.sent,
    error: smtpRes.error || null,
    log: {
      ...updated,
      createdAt: updated.createdAt.toISOString(),
    },
  });
}
