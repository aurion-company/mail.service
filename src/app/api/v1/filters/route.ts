import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const mailbox = (searchParams.get("mailbox") || session.email || "").trim().toLowerCase();

  try {
    const filters = await prisma.mailFilter.findMany({
      where: { mailboxEmail: mailbox },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({
      filters: filters.map((f) => ({
        ...f,
        createdAt: f.createdAt.toISOString(),
      })),
    });
  } catch {
    return NextResponse.json({ filters: [] });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const body = await req.json();
  const mailboxEmail = String(body.mailboxEmail || session.email || "").trim().toLowerCase();
  const name = String(body.name || "").trim();
  const matchFrom = String(body.matchFrom || "").trim();
  const matchSubject = String(body.matchSubject || "").trim();

  if (!name || (!matchFrom && !matchSubject)) {
    return NextResponse.json(
      { error: "Informe um nome e pelo menos um critério (Remetente ou Assunto)." },
      { status: 400 }
    );
  }

  const created = await prisma.mailFilter.create({
    data: {
      mailboxEmail,
      name,
      matchFrom,
      matchSubject,
      actionArchive: Boolean(body.actionArchive),
      actionMarkRead: Boolean(body.actionMarkRead),
      actionStar: Boolean(body.actionStar),
      actionLabel: body.actionLabel ? String(body.actionLabel).trim() : null,
      actionDelete: Boolean(body.actionDelete),
      actionForwardTo: body.actionForwardTo ? String(body.actionForwardTo).trim() : null,
      active: true,
    },
  });

  await recordAuditLog({
    actor: session.email,
    action: "FILTER_CREATED",
    entity: "mailbox",
    target: `${mailboxEmail} → ${name}`,
    details: { id: created.id, matchFrom, matchSubject },
  });

  return NextResponse.json(
    { filter: { ...created, createdAt: created.createdAt.toISOString() } },
    { status: 201 }
  );
}

export async function PATCH(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const body = await req.json();
  const id = String(body.id || "");
  if (!id) {
    return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  }

  const updated = await prisma.mailFilter.update({
    where: { id },
    data: { active: Boolean(body.active) },
  });

  return NextResponse.json({ filter: updated });
}

export async function DELETE(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id") || "";
  if (!id) {
    return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  }

  await prisma.mailFilter.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
