import { NextRequest, NextResponse } from "next/server";
import os from "os";
import { prisma } from "@/lib/prisma";
import { getStore } from "@/lib/store";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const range = searchParams.get("range") || "24h"; // 24h | 7d | 30d

  const now = Date.now();
  const windowMs =
    range === "30d"
      ? 30 * 24 * 3600 * 1000
      : range === "7d"
      ? 7 * 24 * 3600 * 1000
      : 24 * 3600 * 1000;
  const since = new Date(now - windowMs);

  let sentCount = 0;
  let queuedCount = 0;
  let failedCount = 0;
  let bouncedCount = 0;
  let domainCount = 0;
  let activeDomainCount = 0;
  let mailboxCount = 0;
  let apiKeyCount = 0;
  let logTimestamps: { createdAt: Date; status: string }[] = [];

  try {
    const [logs, domains, mailboxes, keys] = await Promise.all([
      prisma.emailLog.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true, status: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.domain.findMany({ select: { status: true } }),
      prisma.mailbox.count(),
      prisma.apiKey.count(),
    ]);

    logTimestamps = logs;
    sentCount = logs.filter((l) => l.status === "SENT" || l.status === "DELIVERED").length;
    queuedCount = logs.filter((l) => l.status === "QUEUED").length;
    bouncedCount = logs.filter((l) => l.status === "BOUNCED").length;
    failedCount = logs.filter((l) => l.status === "FAILED").length;
    domainCount = domains.length;
    activeDomainCount = domains.filter((d) => d.status === "ACTIVE").length;
    mailboxCount = mailboxes;
    apiKeyCount = keys;
  } catch {
    const store = getStore();
    sentCount = store.logs.filter((l) => l.status === "SENT" || l.status === "DELIVERED").length;
    queuedCount = store.logs.filter((l) => l.status === "QUEUED").length;
    bouncedCount = store.logs.filter((l) => l.status === "BOUNCED").length;
    failedCount = store.logs.filter((l) => l.status === "FAILED").length;
    domainCount = store.domains.length;
    activeDomainCount = store.domains.filter((d) => d.status === "ACTIVE").length;
    mailboxCount = store.mailboxes.length;
    apiKeyCount = store.apiKeys.length;
    logTimestamps = store.logs.map((l) => ({
      createdAt: new Date(l.createdAt),
      status: l.status,
    }));
  }

  const storeMessages = getStore().messages;
  const receivedCount = storeMessages.filter((m) => m.folder === "inbox").length;
  const spamCount = storeMessages.filter((m) => m.folder === "spam").length;

  // Série temporal em 16 pontos para o gráfico de área
  const buckets = 16;
  const stepMs = windowMs / buckets;
  const series = Array.from({ length: buckets }, (_, idx) => {
    const start = now - windowMs + idx * stepMs;
    const end = start + stepMs;
    const date = new Date(end);
    const label =
      range === "24h"
        ? date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
        : date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

    const sentInBucket = logTimestamps.filter((l) => {
      const t = l.createdAt.getTime();
      return t >= start && t < end && (l.status === "SENT" || l.status === "DELIVERED");
    }).length;

    const receivedInBucket = storeMessages.filter((m) => {
      const t = new Date(m.receivedAt).getTime();
      return t >= start && t < end && m.folder === "inbox";
    }).length;

    return {
      label,
      sent: sentInBucket,
      received: receivedInBucket,
    };
  });

  // Memória real do servidor / container
  const totalMemMb = Math.round(os.totalmem() / 1024 / 1024);
  const freeMemMb = Math.round(os.freemem() / 1024 / 1024);
  const usedMemMb = Math.max(0, totalMemMb - freeMemMb);
  const appRssMb = Math.round(process.memoryUsage().rss / 1024 / 1024);
  const uptimeHours = Math.round(os.uptime() / 3600);

  const totalProcessed = sentCount + receivedCount + bouncedCount + failedCount + spamCount;
  const cleanCount = sentCount + receivedCount;
  const cleanMailPct =
    totalProcessed > 0 ? Number(((cleanCount / totalProcessed) * 100).toFixed(1)) : 100;

  return NextResponse.json({
    range,
    updatedAt: new Date().toISOString(),
    kpis: {
      receivedMessages: receivedCount,
      sentMessages: sentCount,
      pendingMessages: queuedCount,
      serverMemoryMb: usedMemMb,
      serverTotalMemoryMb: totalMemMb,
      appMemoryMb: appRssMb,
      uptimeHours,
    },
    counts: {
      domains: domainCount,
      activeDomains: activeDomainCount,
      mailboxes: mailboxCount,
      apiKeys: apiKeyCount,
    },
    cleanMailPct,
    rejections: [
      { label: "Spam", count: spamCount, color: "#E11D48" },
      { label: "Bounces", count: bouncedCount, color: "#14B8A6" },
      { label: "Falhas SMTP", count: failedCount, color: "#F59E0B" },
      { label: "Unknown recipient", count: 0, color: "#64748B" },
      { label: "Relay denied", count: 0, color: "#64748B" },
      { label: "Rate limited", count: 0, color: "#64748B" },
    ],
    series,
  });
}
