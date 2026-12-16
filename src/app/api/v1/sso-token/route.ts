import { NextRequest, NextResponse } from "next/server";
import { signSsoToken } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const mailbox = String(body.mailbox || "").trim().toLowerCase();

  if (!mailbox || !mailbox.includes("@")) {
    return NextResponse.json({ error: "Informe um e-mail válido em 'mailbox'" }, { status: 400 });
  }

  const token = signSsoToken(mailbox, 60);

  // Usa o origin da requisição atual ou NEXT_PUBLIC_APP_URL
  const origin =
    req.headers.get("origin") ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://mail.gestaocomercial360.com.br";

  return NextResponse.json({
    token,
    mailbox,
    expiresInSeconds: 60,
    loginUrl: `${origin.replace(/\/+$/, "")}/inbox?mailbox=${encodeURIComponent(mailbox)}&sso=${encodeURIComponent(token)}`,
  });
}
