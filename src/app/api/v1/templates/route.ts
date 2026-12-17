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
    const templates = await prisma.emailTemplate.findMany({
      where: { mailboxEmail: mailbox },
      orderBy: { updatedAt: "desc" },
    });
    return NextResponse.json({
      templates: templates.map((t) => ({
        ...t,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
    });
  } catch {
    return NextResponse.json({ templates: [] });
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
  const subject = String(body.subject || "").trim();
  const htmlBody = String(body.htmlBody || "").trim();

  if (!name || !htmlBody) {
    return NextResponse.json({ error: "Informe nome e conteúdo do template." }, { status: 400 });
  }

  const created = await prisma.emailTemplate.create({
    data: { mailboxEmail, name, subject, htmlBody },
  });

  await recordAuditLog({
    actor: session.email,
    action: "TEMPLATE_CREATED",
    entity: "mailbox",
    target: `${mailboxEmail} → ${name}`,
    details: { id: created.id, subject },
  });

  return NextResponse.json(
    {
      template: {
        ...created,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      },
    },
    { status: 201 }
  );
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

  await prisma.emailTemplate.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
