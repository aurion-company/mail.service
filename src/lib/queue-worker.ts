import { prisma } from "@/lib/prisma";
import { sendViaStalwartSmtp } from "@/lib/smtp";
import { recordHardBounceIfPermanent } from "@/lib/bounce-guard";

const globalForWorker = globalThis as unknown as {
  __aurionQueueWorkerStarted?: boolean;
  __aurionQueueWorkerBusy?: boolean;
};

const MAX_ATTEMPTS = 5;
const POLL_INTERVAL_MS = 60_000; // Reprocessa fila a cada 60 segundos

export async function processQueuedEmails(): Promise<{
  processed: number;
  sent: number;
  failed: number;
}> {
  if (globalForWorker.__aurionQueueWorkerBusy) {
    return { processed: 0, sent: 0, failed: 0 };
  }

  globalForWorker.__aurionQueueWorkerBusy = true;
  let processed = 0;
  let sent = 0;
  let failed = 0;

  try {
    const queued = await prisma.emailLog.findMany({
      where: {
        status: "QUEUED",
        attempts: { lt: MAX_ATTEMPTS },
      },
      orderBy: { createdAt: "asc" },
      take: 10,
    });

    const fallbackFrom = (process.env.STALWART_SMTP_USER || "").trim();

    for (const log of queued) {
      processed += 1;
      // Na primeira retentativa automática, se houver erro prévio de remetente não autorizado, usa a conta SMTP autenticada
      const useFallback =
        Boolean(fallbackFrom) &&
        Boolean(log.errorMsg) &&
        /not authorized|not allowed|sender|501|550|553|rejected/i.test(log.errorMsg || "");
      const fromEmail = useFallback ? fallbackFrom : log.fromEmail;

      const res = await sendViaStalwartSmtp({
        from: fromEmail,
        to: log.toEmail,
        subject: log.subject,
        html: log.htmlBody || `<p>${log.textBody || ""}</p>`,
        text: log.textBody || undefined,
      });

      const nextAttempts = log.attempts + 1;

      if (res.sent) {
        sent += 1;
        await prisma.emailLog.update({
          where: { id: log.id },
          data: {
            fromEmail,
            status: "SENT",
            attempts: nextAttempts,
            messageId: res.messageId || log.messageId,
            errorMsg: null,
          },
        });
      } else {
        failed += 1;
        await prisma.emailLog.update({
          where: { id: log.id },
          data: {
            status: nextAttempts >= MAX_ATTEMPTS ? "FAILED" : "QUEUED",
            attempts: nextAttempts,
            errorMsg: res.error || "Falha ao reprocessar na fila",
          },
        });
      }
    }
  } catch {
    // Evita derrubar o servidor se o banco ainda estiver subindo
  } finally {
    globalForWorker.__aurionQueueWorkerBusy = false;
  }

  return { processed, sent, failed };
}

export async function processRunningCampaigns(targetCampaignId?: string): Promise<{
  campaignsChecked: number;
  sent: number;
  failed: number;
}> {
  let campaignsChecked = 0;
  let sent = 0;
  let failed = 0;

  try {
    const running = await prisma.campaign.findMany({
      where: {
        status: "RUNNING",
        ...(targetCampaignId ? { id: targetCampaignId } : {}),
      },
      orderBy: { createdAt: "asc" },
      take: 5,
    });

    for (const campaign of running) {
      campaignsChecked += 1;
      const batchSize = Math.max(5, Math.min(campaign.ratePerMin || 30, 120));

      const pending = await prisma.campaignRecipient.findMany({
        where: { campaignId: campaign.id, status: "PENDING" },
        orderBy: { createdAt: "asc" },
        take: batchSize,
      });

      if (pending.length === 0) {
        await prisma.campaign.update({
          where: { id: campaign.id },
          data: { status: "COMPLETED" },
        });
        continue;
      }

      let batchSent = 0;
      let batchFailed = 0;

      for (const rec of pending) {
        const displayName = rec.name || rec.email.split("@")[0];
        const personalizedSubject = campaign.subject.replace(/\{\{nome\}\}/gi, displayName);
        const personalizedHtml = campaign.htmlBody.replace(/\{\{nome\}\}/gi, displayName);

        const headers: Record<string, string> = {};
        if (campaign.unsubscribeUrl) {
          headers["List-Unsubscribe"] = `<${campaign.unsubscribeUrl}>, <mailto:${campaign.fromEmail}?subject=unsubscribe>`;
          headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
        } else {
          headers["List-Unsubscribe"] = `<mailto:${campaign.fromEmail}?subject=unsubscribe>`;
        }

        const res = await sendViaStalwartSmtp({
          from: campaign.fromEmail,
          to: rec.email,
          replyTo: campaign.replyTo || undefined,
          subject: personalizedSubject,
          html: personalizedHtml,
          headers,
        });

        if (res.sent) {
          batchSent += 1;
          sent += 1;
          await prisma.campaignRecipient.update({
            where: { id: rec.id },
            data: { status: "SENT", sentAt: new Date(), errorMsg: null },
          });
        } else {
          batchFailed += 1;
          failed += 1;
          await recordHardBounceIfPermanent(rec.email, res.error, `campaign:${campaign.id}`);
          await prisma.campaignRecipient.update({
            where: { id: rec.id },
            data: {
              status: "FAILED",
              errorMsg: res.error || "Falha SMTP Stalwart",
            },
          });
        }
      }

      const remaining = await prisma.campaignRecipient.count({
        where: { campaignId: campaign.id, status: "PENDING" },
      });

      await prisma.campaign.update({
        where: { id: campaign.id },
        data: {
          sentCount: { increment: batchSent },
          failedCount: { increment: batchFailed },
          ...(remaining === 0 ? { status: "COMPLETED" } : {}),
        },
      });
    }
  } catch {
    // Evita derrubar o processo em caso de instabilidade temporária
  }

  return { campaignsChecked, sent, failed };
}

export function startEmailQueueWorker() {
  if (globalForWorker.__aurionQueueWorkerStarted) return;
  globalForWorker.__aurionQueueWorkerStarted = true;

  // Executa uma primeira checagem 15s após subir o servidor e depois a cada 60s
  setTimeout(() => {
    processQueuedEmails().catch(() => {});
    processRunningCampaigns().catch(() => {});
  }, 15_000);

  const timer = setInterval(() => {
    processQueuedEmails().catch(() => {});
    processRunningCampaigns().catch(() => {});
  }, POLL_INTERVAL_MS);

  if (typeof timer.unref === "function") {
    timer.unref();
  }
}
