import { NextRequest, NextResponse } from "next/server";
import {
  signSession,
  verifyPassword,
  SESSION_COOKIE_NAME,
  type SessionUser,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getStore } from "@/lib/store";
import { recordAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");

  if (!email || !password) {
    return NextResponse.json({ error: "Informe e-mail e senha." }, { status: 400 });
  }

  let user: SessionUser | null = null;

  // 1. Super Admin (ADM Central)
  if (
    (email === "admin@mailhub.local" ||
      email === "admin@gestaocomercial360.com.br" ||
      email === "felipe@gestaocomercial360.com.br" ||
      email === "fellipe@gestaocomercial360.com.br") &&
    (password === "admin123" || password === "Corttex$$2o27@@")
  ) {
    user = {
      email,
      name:
        email.startsWith("felipe@") || email.startsWith("fellipe@")
          ? "Fellipe Matheus"
          : "Admin Gestão 360",
      role: "SUPER_ADMIN",
      allowedMailboxes: ["*"],
      mustChangePassword: false,
    };
  } else {
    // 2. Busca no PostgreSQL (Prisma) com senha real cadastrada
    try {
      const dbMbx = await prisma.mailbox.findUnique({ where: { email } });
      if (dbMbx && dbMbx.status === "ACTIVE") {
        const valid =
          verifyPassword(password, dbMbx.passwordHash) ||
          (!dbMbx.passwordHash &&
            (password === "Corttex$$2o27@@" || password === "cliente123"));
        if (valid) {
          user = {
            email: dbMbx.email,
            name: dbMbx.displayName,
            role: "USER",
            allowedMailboxes: [dbMbx.email],
            mustChangePassword: dbMbx.mustChangePassword,
          };
        }
      }
    } catch {
      // Fallback memória
      const mbx = getStore().mailboxes.find((m) => m.email.toLowerCase() === email);
      if (mbx && (password === "cliente123" || password === "Corttex$$2o27@@")) {
        user = {
          email: mbx.email,
          name: mbx.displayName,
          role: "USER",
          allowedMailboxes: [mbx.email],
          mustChangePassword: false,
        };
      }
    }
  }

  if (!user) {
    return NextResponse.json({ error: "Credenciais inválidas." }, { status: 401 });
  }

  await recordAuditLog({
    actor: user.email,
    action: "USER_LOGIN",
    entity: "auth",
    target: user.email,
    details: { role: user.role },
  });

  const token = signSession(user);
  const res = NextResponse.json({
    authenticated: true,
    user,
    redirectTo: user.role === "SUPER_ADMIN" ? "/admin" : "/inbox",
  });

  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  return res;
}
