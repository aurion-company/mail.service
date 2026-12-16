import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { prisma } from "@/lib/prisma";
import { syncMailboxToStalwart } from "@/lib/stalwart";

export async function GET() {
  try {
    const dbMailboxes = await prisma.mailbox.findMany({
      include: { domain: true },
      orderBy: { createdAt: "desc" },
    });
    if (dbMailboxes.length > 0) {
      return NextResponse.json({
        mailboxes: dbMailboxes.map((m) => ({
          id: m.id,
          email: m.email,
          displayName: m.displayName,
          type: m.type,
          role: m.role,
          status: m.status,
          quotaMb: m.quotaMb,
          usedMb: m.usedMb,
          domainName: m.domain.name,
          createdAt: m.createdAt.toISOString(),
        })),
      });
    }
  } catch {
    // Fallback para store em memória
  }

  return NextResponse.json({ mailboxes: getStore().mailboxes });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { email, displayName, type, role, password, quotaMb } = body;

  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail.includes("@")) {
    return NextResponse.json({ error: "E-mail inválido" }, { status: 400 });
  }

  const domainName = cleanEmail.split("@")[1];
  const stalwart = await syncMailboxToStalwart({
    email: cleanEmail,
    displayName: displayName || cleanEmail.split("@")[0],
    password,
    quotaMb: Number(quotaMb) || 5120,
  });

  try {
    let dom = await prisma.domain.findUnique({ where: { name: domainName } });
    if (!dom) {
      dom = await prisma.domain.create({
        data: { name: domainName, status: "ACTIVE" },
      });
    }
    const created = await prisma.mailbox.create({
      data: {
        email: cleanEmail,
        displayName: displayName || cleanEmail.split("@")[0],
        type: type === "SHARED" ? "SHARED" : "PERSONAL",
        role: ["OWNER", "TEAM_INBOX", "SYSTEM"].includes(role) ? role : "OWNER",
        status: "ACTIVE",
        quotaMb: Number(quotaMb) || 5120,
        domainId: dom.id,
      },
    });
    return NextResponse.json(
      {
        mailbox: {
          ...created,
          domainName,
          createdAt: created.createdAt.toISOString(),
        },
        stalwartSynced: stalwart.synced,
      },
      { status: 201 }
    );
  } catch {
    const store = getStore();
    if (store.mailboxes.some((m) => m.email === cleanEmail)) {
      return NextResponse.json({ error: "Caixa de entrada já existe" }, { status: 409 });
    }
    const newMailbox = {
      id: `mbx_${Date.now()}`,
      email: cleanEmail,
      displayName: displayName || cleanEmail.split("@")[0],
      type: (type === "SHARED" ? "SHARED" : "PERSONAL") as "PERSONAL" | "SHARED",
      role: (["OWNER", "TEAM_INBOX", "SYSTEM"].includes(role) ? role : "OWNER") as
        | "OWNER"
        | "TEAM_INBOX"
        | "SYSTEM",
      status: "ACTIVE" as const,
      quotaMb: Number(quotaMb) || 5120,
      usedMb: 0,
      domainName,
      createdAt: new Date().toISOString(),
    };
    store.mailboxes.unshift(newMailbox);
    return NextResponse.json({ mailbox: newMailbox, stalwartSynced: stalwart.synced }, { status: 201 });
  }
}

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id") || "";

  try {
    await prisma.mailbox.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch {
    const store = getStore();
    const idx = store.mailboxes.findIndex((m) => m.id === id);
    if (idx === -1) {
      return NextResponse.json({ error: "Caixa não encontrada" }, { status: 404 });
    }
    store.mailboxes.splice(idx, 1);
    return NextResponse.json({ deleted: true });
  }
}
