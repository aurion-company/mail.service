import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { signSession, SESSION_COOKIE_NAME } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const token = searchParams.get("token") || "";
  const store = getStore();
  const entry = store.ssoTokens.get(token);

  if (!entry || entry.expiresAt < Date.now()) {
    return NextResponse.redirect(new URL("/login?error=sso_expired", req.url));
  }

  store.ssoTokens.delete(token);
  const mbx = store.mailboxes.find((m) => m.email === entry.mailbox);

  const sessionToken = signSession({
    email: entry.mailbox,
    name: mbx?.displayName || entry.mailbox.split("@")[0],
    role: "USER",
    allowedMailboxes: [entry.mailbox],
  });

  const res = NextResponse.redirect(
    new URL(`/inbox?mailbox=${encodeURIComponent(entry.mailbox)}`, req.url)
  );
  res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });

  return res;
}
