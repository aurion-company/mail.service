import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { syncMailboxToStalwart } from "@/lib/stalwart";

export async function GET() {
  const store = getStore();
  return NextResponse.json({ mailboxes: store.mailboxes });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { email, displayName, type, role, password, quotaMb } = body;

  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail.includes("@")) {
    return NextResponse.json({ error: "E-mail inválido" }, { status: 400 });
  }

  const store = getStore();
  if (store.mailboxes.some((m) => m.email === cleanEmail)) {
    return NextResponse.json({ error: "Caixa de entrada já existe" }, { status: 409 });
  }

  const domainName = cleanEmail.split("@")[1];
  const stalwart = await syncMailboxToStalwart({
    email: cleanEmail,
    displayName: displayName || cleanEmail.split("@")[0],
    password,
    quotaMb: Number(quotaMb) || 5120,
  });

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

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const store = getStore();
  const idx = store.mailboxes.findIndex((m) => m.id === id);
  if (idx === -1) {
    return NextResponse.json({ error: "Caixa não encontrada" }, { status: 404 });
  }
  store.mailboxes.splice(idx, 1);
  return NextResponse.json({ deleted: true });
}
