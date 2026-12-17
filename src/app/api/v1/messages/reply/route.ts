import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { prisma } from "@/lib/prisma";
import { enqueueEmail } from "@/lib/queue";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { messageId, from, to, subject, html, text } = body;

    if (!from || !to || !subject) {
      return NextResponse.json({ error: "Campos obrigatórios: from, to, subject" }, { status: 400 });
    }

    const store = getStore();
    const id = `reply_${Date.now()}`;
    const queueResult = await enqueueEmail({
      logId: id,
      from,
      to,
      subject: subject.startsWith("Re:") ? subject : `Re: ${subject}`,
      html,
      text,
      systemName: "Webmail Reply",
    });

    const sentMsg = {
      id: `msg_${Date.now()}`,
      mailbox: from,
      folder: "sent" as const,
      labels: [],
      fromName: from.split("@")[0],
      fromEmail: from,
      toEmail: to,
      subject: subject.startsWith("Re:") ? subject : `Re: ${subject}`,
      preview: (text || html || "").replace(/<[^>]+>/g, "").slice(0, 120),
      htmlBody: html || `<p>${text || ""}</p>`,
      unread: false,
      starred: false,
      hasAttachments: false,
      receivedAt: new Date().toISOString(),
      timeLabel: "Agora",
    };

    try {
      const dbMsg = await prisma.webmailMessage.create({
        data: {
          mailbox: from,
          folder: "sent",
          labels: [],
          fromName: from.split("@")[0],
          fromEmail: from,
          toEmail: to,
          subject: subject.startsWith("Re:") ? subject : `Re: ${subject}`,
          preview: (text || html || "").replace(/<[^>]+>/g, "").slice(0, 120),
          htmlBody: html || `<p>${text || ""}</p>`,
          unread: false,
          starred: false,
          hasAttachments: false,
        },
      });
      sentMsg.id = dbMsg.id;
    } catch {
      store.messages.unshift(sentMsg);
    }

    return NextResponse.json({
      id,
      inReplyTo: messageId || null,
      queuedInBullMQ: queueResult.queued,
      message: sentMsg,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao responder" },
      { status: 500 }
    );
  }
}
