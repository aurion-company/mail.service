import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { enqueueEmail } from "@/lib/queue";

function validateBearer(req: NextRequest) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  const store = getStore();
  // Aceita qualquer chave cadastrada que comece com o prefixo ou chave demo
  const matched = store.apiKeys.find(
    (k) => k.active && (token.startsWith(k.keyPrefix) || token === k.rawKeyPreview)
  );
  return matched || null;
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = validateBearer(req);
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

    const store = getStore();
    const id = `log_${Date.now()}`;
    const toStr = Array.isArray(to) ? to.join(", ") : String(to);
    const systemName = apiKey ? apiKey.name : "Webmail MailHub";

    const queueResult = await enqueueEmail({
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

    const newLog = {
      id,
      messageId: `<${id}@${from.split("@")[1] || "mailhub.local"}>`,
      apiKeyId: apiKey?.id || null,
      systemName,
      fromEmail: from,
      toEmail: toStr,
      subject,
      htmlBody: html || `<p>${text || ""}</p>`,
      textBody: text || "",
      status: queueResult.queued ? ("QUEUED" as const) : ("SENT" as const),
      attempts: queueResult.queued ? 0 : 1,
      errorMsg: null,
      tags: tags || {},
      metadata: metadata || {},
      createdAt: new Date().toISOString(),
    };

    store.logs.unshift(newLog);
    if (apiKey) {
      apiKey.sentToday += 1;
      apiKey.lastUsedAt = new Date().toISOString();
    }

    // Também registra em Enviados no Webmail
    store.messages.unshift({
      id: `msg_${Date.now()}`,
      mailbox: from,
      folder: "sent",
      labels: [],
      fromName: systemName,
      fromEmail: from,
      toEmail: toStr,
      subject,
      preview: (text || html || "").replace(/<[^>]+>/g, "").slice(0, 120),
      htmlBody: html || `<p>${text || ""}</p>`,
      unread: false,
      starred: false,
      hasAttachments: false,
      receivedAt: new Date().toISOString(),
      timeLabel: "Agora",
    });

    return NextResponse.json(
      {
        id: newLog.id,
        messageId: newLog.messageId,
        status: newLog.status,
        queuedInBullMQ: queueResult.queued,
      },
      { status: 202 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao processar envio" },
      { status: 500 }
    );
  }
}
