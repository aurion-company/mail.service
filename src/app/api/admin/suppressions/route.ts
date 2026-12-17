import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { validateRecipientEmail } from "@/lib/bounce-guard";
import { recordAuditLog } from "@/lib/audit";

export async function GET() {
  const session = await getServerSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }

  try {
    const items = await prisma.suppression.findMany({
      orderBy: { createdAt: "desc" },
      take: 300,
    });
    return NextResponse.json({
      suppressions: items.map((s) => ({
        ...s,
        createdAt: s.createdAt.toISOString(),
      })),
    });
  } catch {
    return NextResponse.json({ suppressions: [] });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }

  const body = await req.json();
  const action = String(body.action || "add");
  const email = String(body.email || "").trim().toLowerCase();

  if (!email) {
    return NextResponse.json({ error: "Informe um e-mail." }, { status: 400 });
  }

  // Testador ao vivo do Validador Anti-Bounce (4 camadas)
  if (action === "validate") {
    const result = await validateRecipientEmail(email, {
      checkMx: true,
      checkSuppression: true,
    });
    return NextResponse.json({ result });
  }

  // Adição manual à Lista de Supressão
  if (!email.includes("@")) {
    return NextResponse.json({ error: "E-mail inválido." }, { status: 400 });
  }

  const reason = String(body.reason || "MANUAL").toUpperCase();
  const errorMsg = body.errorMsg ? String(body.errorMsg).trim() : "Bloqueado manualmente pelo administrador";

  const created = await prisma.suppression.upsert({
    where: { email },
    update: { reason, source: session.email, errorMsg },
    create: { email, reason, source: session.email, errorMsg },
  });

  await recordAuditLog({
    actor: session.email,
    action: "SUPPRESSION_ADDED",
    entity: "system",
    target: email,
    details: { reason },
  });

  return NextResponse.json(
    { suppression: { ...created, createdAt: created.createdAt.toISOString() } },
    { status: 201 }
  );
}

export async function DELETE(req: NextRequest) {
  const session = await getServerSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id") || "";
  if (!id) {
    return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  }

  const deleted = await prisma.suppression.delete({ where: { id } });
  await recordAuditLog({
    actor: session.email,
    action: "SUPPRESSION_REMOVED",
    entity: "system",
    target: deleted.email,
    details: { id },
  });

  return NextResponse.json({ deleted: true });
}
