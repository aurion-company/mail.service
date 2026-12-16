import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getStore } from "@/lib/store";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { mailbox } = body;

  if (!mailbox) {
    return NextResponse.json({ error: "Informe o campo 'mailbox'" }, { status: 400 });
  }

  const token = crypto.randomBytes(24).toString("hex");
  const expiresAt = Date.now() + 60_000; // 60 segundos
  const store = getStore();
  store.ssoTokens.set(token, { mailbox, expiresAt });

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3002";

  return NextResponse.json({
    token,
    mailbox,
    expiresInSeconds: 60,
    loginUrl: `${baseUrl}/inbox?mailbox=${encodeURIComponent(mailbox)}&sso=${token}`,
  });
}
