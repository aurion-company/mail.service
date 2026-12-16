import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const system = searchParams.get("system");
  const status = searchParams.get("status");
  const q = (searchParams.get("q") || "").toLowerCase();

  let logs: {
    id: string;
    messageId: string | null;
    apiKeyId: string | null;
    systemName: string;
    fromEmail: string;
    toEmail: string;
    subject: string;
    htmlBody: string | null;
    textBody: string | null;
    status: string;
    attempts: number;
    errorMsg: string | null;
    tags: unknown;
    metadata: unknown;
    createdAt: string;
  }[] = [];

  try {
    const dbLogs = await prisma.emailLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    if (dbLogs.length > 0) {
      logs = dbLogs.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      }));
    } else {
      logs = getStore().logs;
    }
  } catch {
    logs = getStore().logs;
  }

  if (system && system !== "all") {
    logs = logs.filter(
      (l) =>
        l.systemName.toLowerCase().includes(system.toLowerCase()) ||
        l.apiKeyId === system
    );
  }

  if (status && status !== "all") {
    logs = logs.filter((l) => l.status === status);
  }

  if (q) {
    logs = logs.filter(
      (l) =>
        l.toEmail.toLowerCase().includes(q) ||
        l.subject.toLowerCase().includes(q) ||
        l.fromEmail.toLowerCase().includes(q)
    );
  }

  const total = logs.length;
  const delivered = logs.filter((l) => l.status === "DELIVERED" || l.status === "SENT").length;
  const queued = logs.filter((l) => l.status === "QUEUED").length;
  const failed = logs.filter((l) => l.status === "BOUNCED" || l.status === "FAILED").length;
  const deliveryRate = total > 0 ? Number(((delivered / total) * 100).toFixed(1)) : 100;

  return NextResponse.json({
    metrics: {
      sentToday: total,
      deliveryRate,
      queued,
      failed,
    },
    logs,
  });
}
