import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { prisma } from "@/lib/prisma";
import { sendViaStalwartSmtp } from "@/lib/smtp";
import { enqueueEmail } from "@/lib/queue";

async function validateBearer(req: NextRequest) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;

  try {
    const dbKeys = await prisma.apiKey.findMany({ where: { active: true } });
    const matchedDb = dbKeys.find((k) => token.startsWith(k.keyPrefix));
    if (matchedDb) {
      return { id: matchedDb.id, name: matchedDb.name, fromDb: true };
    }
  } catch {
    // Fallback para store em memória
  }

  const store = getStore();
  const matched = store.apiKeys.find(
    (k) => k.active && (token.startsWith(k.keyPrefix) || token === k.rawKeyPreview)
  );
  return matched ? { id: matched.id, name: matched.name, fromDb: false } : null;
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = await validateBearer(req);
    const body = await req.json();
    const { from, to, cc, bcc, subject, html, text, tags, metadata, internalWebmail } = body;

    if (!apiKey && !internalWebmail) {
      return NextResponse.json(
        { error: "Unauthorized. Envie Authorization: Bearer sk_live_..." },
        { status: 401 }
      );
    }

    if (!from || !to || !subject) {
      return NextResponse.json(
        { error: "Campos obrigatórios: from, to, subject" },
        { status: 400 }
      );
    }

    const toStr = Array.isArray(to) ? to.join(", ") : String(to);
    const systemName = apiKey ? apiKey.name : "Webmail AurionMail";
    const id = `log_${Date.now()}`;

    // Envia diretamente pelo Stalwart SMTP (porta 465 SSL/TLS) para entrega imediata
    const smtpRes = await sendViaStalwartSmtp({
      from,
      to,
      cc,
      bcc,
      subject,
      html: html || `<p>${text || ""}</p>`,
      text,
    });

    // Se o SMTP direto não estiver disponível, enfileira no BullMQ (Redis)
    let queuedInBullMQ = false;
    if (!smtpRes.sent) {
      const qRes = await enqueueEmail({
        logId: id,
        from,
        to,
        cc,
        bcc,
        subject,
        html,
        text,
        systemName,
      });
      queuedInBullMQ = qRes.queued;
    }

    const status = smtpRes.sent
      ? "SENT"
      : queuedInBullMQ
      ? "QUEUED"
      : "FAILED";

    const messageId =
      smtpRes.messageId || `<${id}@${from.split("@")[1] || "gestaocomercial360.com.br"}>`;

    // Persiste no PostgreSQL via Prisma (se conectado)
    let persistedId = id;
    try {
      const created = await prisma.emailLog.create({
        data: {
          messageId,
          apiKeyId: apiKey?.fromDb ? apiKey.id : null,
          systemName,
          fromEmail: from,
          toEmail: toStr,
          subject,
          htmlBody: html || `<p>${text || ""}</p>`,
          textBody: text || "",
          status,
          attempts: smtpRes.sent ? 1 : 0,
          errorMsg: smtpRes.sent ? null : smtpRes.error || null,
          tags: tags || {},
          metadata: metadata || {},
        },
      });
      persistedId = created.id;
      if (apiKey?.fromDb) {
        await prisma.apiKey.update({
          where: { id: apiKey.id },
          data: { lastUsedAt: new Date() },
        });
      }
    } catch {
      // Fallback em memória
      const store = getStore();
      store.logs.unshift({
        id,
        messageId,
        apiKeyId: apiKey?.id || null,
        systemName,
        fromEmail: from,
        toEmail: toStr,
        subject,
        htmlBody: html || `<p>${text || ""}</p>`,
        textBody: text || "",
        status,
        attempts: smtpRes.sent ? 1 : 0,
        errorMsg: smtpRes.sent ? null : smtpRes.error || null,
        tags: tags || {},
        metadata: metadata || {},
        createdAt: new Date().toISOString(),
      });
    }

    // Registra na pasta Enviados do Webmail (PostgreSQL + fallback memória)
    const msgPreview = (text || html || "").replace(/<[^>]+>/g, "").slice(0, 120);
    const msgHtml = html || `<p>${text || ""}</p>`;
    try {
      await prisma.webmailMessage.create({
        data: {
          mailbox: from,
          folder: "sent",
          labels: [],
          fromName: systemName,
          fromEmail: from,
          toEmail: toStr,
          subject,
          preview: msgPreview,
          htmlBody: msgHtml,
          unread: false,
          starred: false,
          hasAttachments: false,
        },
      });
    } catch {
      const store = getStore();
      store.messages.unshift({
        id: `msg_${Date.now()}`,
        mailbox: from,
        folder: "sent",
        labels: [],
        fromName: systemName,
        fromEmail: from,
        toEmail: toStr,
        subject,
        preview: msgPreview,
        htmlBody: msgHtml,
        unread: false,
        starred: false,
        hasAttachments: false,
        receivedAt: new Date().toISOString(),
        timeLabel: "Agora",
      });
    }

    return NextResponse.json(
      {
        id: persistedId,
        messageId,
        status,
        sentViaStalwart: smtpRes.sent,
        queuedInBullMQ,
        error: smtpRes.sent ? undefined : smtpRes.error,
      },
      { status: smtpRes.sent || queuedInBullMQ ? 202 : 502 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao processar envio" },
      { status: 500 }
    );
  }
}
