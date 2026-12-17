import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export interface LabelItem {
  id: string;
  mailboxEmail: string;
  name: string;
  color: string;
  createdAt: string;
}

const DEFAULT_LABELS = [
  { name: "Produtores", color: "#2563EB" },
  { name: "Financeiro", color: "#10B981" },
  { name: "Suporte", color: "#F59E0B" },
  { name: "Prioridade", color: "#EF4444" },
];

const globalForLabels = globalThis as unknown as { __aurionLabels?: LabelItem[] };
function getMemoryLabels(): LabelItem[] {
  if (!globalForLabels.__aurionLabels) {
    globalForLabels.__aurionLabels = [];
  }
  return globalForLabels.__aurionLabels;
}

export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const mailbox = (searchParams.get("mailbox") || session.email || "").trim().toLowerCase();
  if (!mailbox) {
    return NextResponse.json({ labels: [] });
  }

  try {
    let dbLabels = await prisma.mailboxLabel.findMany({
      where: { mailboxEmail: mailbox },
      orderBy: { createdAt: "asc" },
    });

    // Seed inicial de etiquetas padrão se a caixa ainda não tiver nenhuma
    if (dbLabels.length === 0) {
      await prisma.mailboxLabel.createMany({
        data: DEFAULT_LABELS.map((l) => ({
          mailboxEmail: mailbox,
          name: l.name,
          color: l.color,
        })),
        skipDuplicates: true,
      });
      dbLabels = await prisma.mailboxLabel.findMany({
        where: { mailboxEmail: mailbox },
        orderBy: { createdAt: "asc" },
      });
    }

    return NextResponse.json({
      labels: dbLabels.map((l) => ({
        id: l.id,
        mailboxEmail: l.mailboxEmail,
        name: l.name,
        color: l.color,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  } catch {
    const mem = getMemoryLabels().filter((l) => l.mailboxEmail === mailbox);
    if (mem.length === 0) {
      const seeded = DEFAULT_LABELS.map((l, idx) => ({
        id: `lbl_seed_${idx}_${mailbox}`,
        mailboxEmail: mailbox,
        name: l.name,
        color: l.color,
        createdAt: new Date().toISOString(),
      }));
      getMemoryLabels().push(...seeded);
      return NextResponse.json({ labels: seeded });
    }
    return NextResponse.json({ labels: mem });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const body = await req.json();
  const mailboxEmail = String(body.mailbox || session.email || "").trim().toLowerCase();
  const name = String(body.name || "").trim();
  const color = String(body.color || "#2563EB").trim();

  if (!mailboxEmail || !name) {
    return NextResponse.json({ error: "Informe o nome da pasta/etiqueta." }, { status: 400 });
  }

  if (name.length > 36) {
    return NextResponse.json({ error: "O nome deve ter no máximo 36 caracteres." }, { status: 400 });
  }

  try {
    const existing = await prisma.mailboxLabel.findUnique({
      where: { mailboxEmail_name: { mailboxEmail, name } },
    });
    if (existing) {
      return NextResponse.json({ error: "Já existe uma pasta/etiqueta com esse nome." }, { status: 409 });
    }

    const created = await prisma.mailboxLabel.create({
      data: { mailboxEmail, name, color },
    });

    await recordAuditLog({
      actor: session.email,
      action: "LABEL_CREATED",
      entity: "mailbox",
      target: `${mailboxEmail} → ${name}`,
      details: { mailboxEmail, name, color },
    });

    return NextResponse.json(
      {
        label: {
          id: created.id,
          mailboxEmail: created.mailboxEmail,
          name: created.name,
          color: created.color,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch {
    const mem = getMemoryLabels();
    if (mem.some((l) => l.mailboxEmail === mailboxEmail && l.name.toLowerCase() === name.toLowerCase())) {
      return NextResponse.json({ error: "Já existe uma pasta/etiqueta com esse nome." }, { status: 409 });
    }
    const item: LabelItem = {
      id: `lbl_${Date.now()}`,
      mailboxEmail,
      name,
      color,
      createdAt: new Date().toISOString(),
    };
    mem.push(item);
    return NextResponse.json({ label: item }, { status: 201 });
  }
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

  try {
    const deleted = await prisma.mailboxLabel.delete({ where: { id } });
    await recordAuditLog({
      actor: session.email,
      action: "LABEL_DELETED",
      entity: "mailbox",
      target: `${deleted.mailboxEmail} → ${deleted.name}`,
      details: { id, name: deleted.name },
    });
    return NextResponse.json({ deleted: true });
  } catch {
    const mem = getMemoryLabels();
    const idx = mem.findIndex((l) => l.id === id);
    if (idx !== -1) mem.splice(idx, 1);
    return NextResponse.json({ deleted: true });
  }
}
