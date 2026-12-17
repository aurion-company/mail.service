import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import type { Prisma } from "@prisma/client";

export interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  entity: "domain" | "mailbox" | "apikey" | "system" | "auth" | string;
  target: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

const globalForAudit = globalThis as unknown as { __aurionAuditLogs?: AuditEntry[] };

function getMemoryAudit(): AuditEntry[] {
  if (!globalForAudit.__aurionAuditLogs) {
    globalForAudit.__aurionAuditLogs = [];
  }
  return globalForAudit.__aurionAuditLogs;
}

export async function recordAuditLog(input: {
  actor?: string;
  action: string;
  entity: "domain" | "mailbox" | "apikey" | "system" | "auth";
  target?: string | null;
  details?: Record<string, unknown>;
}) {
  let actor = input.actor;
  if (!actor) {
    try {
      const session = await getServerSession();
      actor = session?.email || "sistema";
    } catch {
      actor = "sistema";
    }
  }

  const target = input.target ?? null;
  const details = input.details ?? undefined;

  try {
    await prisma.auditLog.create({
      data: {
        actor,
        action: input.action,
        entity: input.entity,
        target,
        details: details as Prisma.InputJsonValue | undefined,
      },
    });
  } catch {
    getMemoryAudit().unshift({
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      actor,
      action: input.action,
      entity: input.entity,
      target,
      details: input.details ?? null,
      createdAt: new Date().toISOString(),
    });
  }
}

export async function listAuditLogs(params?: {
  entity?: string;
  q?: string;
  limit?: number;
}): Promise<AuditEntry[]> {
  const limit = params?.limit || 150;
  let items: AuditEntry[] = [];

  try {
    const dbLogs = await prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    items = dbLogs.map((l) => ({
      id: l.id,
      actor: l.actor,
      action: l.action,
      entity: l.entity,
      target: l.target,
      details: (l.details as Record<string, unknown>) || null,
      createdAt: l.createdAt.toISOString(),
    }));
  } catch {
    items = getMemoryAudit().slice(0, limit);
  }

  if (params?.entity && params.entity !== "all") {
    items = items.filter((i) => i.entity === params.entity);
  }
  if (params?.q) {
    const q = params.q.toLowerCase();
    items = items.filter(
      (i) =>
        i.actor.toLowerCase().includes(q) ||
        i.action.toLowerCase().includes(q) ||
        (i.target || "").toLowerCase().includes(q)
    );
  }

  return items;
}
