import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { prisma } from "@/lib/prisma";
import { sendViaStalwartSmtp } from "@/lib/smtp";
import { enqueueEmail } from "@/lib/queue";
import { validateRecipientEmail, recordHardBounceIfPermanent } from "@/lib/bounce-guard";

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
    const {
      from,
      to,
      cc,
      bcc,
      replyTo,
      subject,
      html,
      text,
      attachments,
      readReceipt,
      tags,
      metadata,
      internalWebmail,
    } = body;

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

    const toList = (Array.isArray(to) ? to : String(to).split(","))
      .map((s) => String(s).trim())
      .filter(Boolean);
    const toStr = toList.join(", ");
    const systemName = apiKey ? apiKey.name : "Webmail AurionMail";
    const id = `log_${Date.now()}`;

    // Validador Anti-Bounce (4 camadas: sintaxe, typo, descartável, supressão, DNS MX)
    if (toList.length === 1) {
      const check = await validateRecipientEmail(toList[0], {
        checkMx: true,
        checkSuppression: true,
      });
      if (!check.valid) {
        try {
          await prisma.emailLog.create({
            data: {
              messageId: `<blocked_${id}@aurionmail>`,
              apiKeyId: apiKey?.fromDb ? apiKey.id : null,
              systemName,
              fromEmail: from,
              toEmail: toStr,
              subject,
              htmlBody: html || `<p>${text || ""}</p>`,
              textBody: text || "",
              status: "BOUNCED",
              attempts: 0,
              errorMsg: `Anti-Bounce (${check.code}): ${check.reason}`,
              tags: tags || {},
              metadata: metadata || {},
            },
          });
        } catch {
          // segue se DB indisponível
        }
        return NextResponse.json(
          {
            error: check.reason || "Destinatário bloqueado pelo Anti-Bounce",
            code: check.code,
            suggestion: check.suggestion,
            blockedByAntiBounce: true,
          },
          { status: 422 }
        );
      }
    }

    const normalizedAttachments = Array.isArray(attachments)
      ? attachments
          .filter((a: Record<string, unknown>) => a && a.filename && a.content)
          .map((a: Record<string, unknown>) => ({
            filename: String(a.filename),
            content: String(a.content),
            encoding: (a.encoding === "utf-8" ? "utf-8" : "base64") as "base64" | "utf-8",
            contentType: a.contentType ? String(a.contentType) : "application/pdf",
          }))
      : [];

    const attachmentMeta = normalizedAttachments.map((a) => {
      const approxBytes = a.encoding === "base64" ? Math.round((a.content.length * 3) / 4) : a.content.length;
      const sizeLabel =
        approxBytes >= 1024 * 1024
          ? `${(approxBytes / (1024 * 1024)).toFixed(1)} MB`
          : `${Math.max(1, Math.round(approxBytes / 1024))} KB`;
      return { name: a.filename, size: sizeLabel, type: a.contentType };
    });

    // Envia diretamente pelo Stalwart SMTP (porta 465 SSL/TLS) para entrega imediata
    const smtpRes = await sendViaStalwartSmtp({
      from,
      to,
      cc,
      bcc,
      replyTo,
      subject,
      html: html || `<p>${text || ""}</p>`,
      text,
      attachments: normalizedAttachments,
      ...(readReceipt ? { headers: { "Disposition-Notification-To": from } } : {}),
    });

    // Se o SMTP retornou Hard Bounce permanente (550/551/553/554), adiciona automaticamente à Lista de Supressão
    let hardBounced = false;
    if (!smtpRes.sent && toList.length === 1) {
      hardBounced = await recordHardBounceIfPermanent(toList[0], smtpRes.error, "api_send");
    }

    // Se o SMTP direto não estiver disponível (e não for hard bounce permanente), enfileira no BullMQ (Redis)
    let queuedInBullMQ = false;
    if (!smtpRes.sent && !hardBounced) {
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
      : hardBounced
      ? "BOUNCED"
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
          metadata: {
            ...(metadata || {}),
            ...(attachmentMeta.length > 0 ? { attachments: attachmentMeta } : {}),
          },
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
          hasAttachments: attachmentMeta.length > 0,
          attachments: attachmentMeta.length > 0 ? attachmentMeta : undefined,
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
        attachmentsCount: normalizedAttachments.length,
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
