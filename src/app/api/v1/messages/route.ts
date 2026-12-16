import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mailbox = searchParams.get("mailbox");
  const folder = searchParams.get("folder") || "inbox";
  const q = (searchParams.get("q") || "").toLowerCase();

  const store = getStore();
  let items = store.messages;

  if (mailbox && mailbox !== "all") {
    items = items.filter((m) => m.mailbox === mailbox);
  }

  if (folder === "starred") {
    items = items.filter((m) => m.starred);
  } else if (folder !== "all") {
    items = items.filter((m) => m.folder === folder);
  }

  if (q) {
    items = items.filter(
      (m) =>
        m.subject.toLowerCase().includes(q) ||
        m.fromName.toLowerCase().includes(q) ||
        m.fromEmail.toLowerCase().includes(q) ||
        m.preview.toLowerCase().includes(q)
    );
  }

  return NextResponse.json({
    total: items.length,
    mailbox: mailbox || "all",
    folder,
    messages: items,
  });
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  const { id, unread, starred, folder } = body;
  const store = getStore();
  const msg = store.messages.find((m) => m.id === id);
  if (!msg) {
    return NextResponse.json({ error: "Mensagem não encontrada" }, { status: 404 });
  }
  if (typeof unread === "boolean") msg.unread = unread;
  if (typeof starred === "boolean") msg.starred = starred;
  if (folder) msg.folder = folder;
  return NextResponse.json({ message: msg });
}
