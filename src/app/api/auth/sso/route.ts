import { NextRequest, NextResponse } from "next/server";
import { verifySsoToken, signSession, SESSION_COOKIE_NAME } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const token = searchParams.get("token") || "";
  const verified = verifySsoToken(token);

  if (!verified) {
    return NextResponse.redirect(new URL("/login?error=sso_expired", req.url));
  }

  let displayName = verified.mailbox.split("@")[0];
  let mustChangePassword = false;

  try {
    const mbx = await prisma.mailbox.findUnique({
      where: { email: verified.mailbox },
    });
    if (mbx) {
      displayName = mbx.displayName;
      mustChangePassword = mbx.mustChangePassword;
    }
  } catch {
    // Segue com nome padrão
  }

  const sessionToken = signSession({
    email: verified.mailbox,
    name: displayName,
    role: "USER",
    allowedMailboxes: [verified.mailbox],
    mustChangePassword,
  });

  const res = NextResponse.redirect(
    new URL(`/inbox?mailbox=${encodeURIComponent(verified.mailbox)}`, req.url)
  );
  res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });

  return res;
}
