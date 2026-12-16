import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const system = searchParams.get("system");
  const status = searchParams.get("status");
  const q = (searchParams.get("q") || "").toLowerCase();

  const store = getStore();
  let logs = store.logs;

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
