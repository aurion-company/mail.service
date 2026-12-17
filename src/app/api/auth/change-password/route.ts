import { NextRequest, NextResponse } from "next/server";
import {
  getServerSession,
  hashPassword,
  signSession,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { updateMailboxInStalwart } from "@/lib/stalwart";
import { recordAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const body = await req.json();
  const newPassword = String(body.newPassword || "").trim();
  const confirmPassword = String(body.confirmPassword || "").trim();

  if (newPassword.length < 8) {
    return NextResponse.json(
      { error: "A nova senha precisa ter no mínimo 8 caracteres." },
      { status: 400 }
    );
  }

  if (newPassword !== confirmPassword) {
    return NextResponse.json({ error: "As senhas não coincidem." }, { status: 400 });
  }

  // Atualiza no PostgreSQL e sincroniza no Stalwart
  try {
    await prisma.mailbox.update({
      where: { email: session.email },
      data: {
        passwordHash: hashPassword(newPassword),
        mustChangePassword: false,
      },
    });
  } catch {
    // Segue se não estiver no DB
  }

  await updateMailboxInStalwart({
    email: session.email,
    password: newPassword,
  });

  await recordAuditLog({
    actor: session.email,
    action: "PASSWORD_CHANGED",
    entity: "auth",
    target: session.email,
    details: { firstLoginReset: Boolean(session.mustChangePassword) },
  });

  const updatedUser = { ...session, mustChangePassword: false };
  const token = signSession(updatedUser);

  const res = NextResponse.json({ updated: true, user: updatedUser });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
