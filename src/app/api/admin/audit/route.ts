import { NextRequest, NextResponse } from "next/server";
import { listAuditLogs } from "@/lib/audit";
import { getServerSession } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const entity = searchParams.get("entity") || "all";
  const q = searchParams.get("q") || "";
  const limit = Math.min(Number(searchParams.get("limit")) || 200, 500);

  const logs = await listAuditLogs({ entity, q, limit });

  return NextResponse.json({
    logs,
    total: logs.length,
    exportedAt: new Date().toISOString(),
  });
}
