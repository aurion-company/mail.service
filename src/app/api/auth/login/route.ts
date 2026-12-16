import { NextRequest, NextResponse } from "next/server";
import { signSession, SESSION_COOKIE_NAME, type SessionUser } from "@/lib/auth";
import { getStore } from "@/lib/store";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");

  if (!email || !password) {
    return NextResponse.json({ error: "Informe e-mail e senha." }, { status: 400 });
  }

  let user: SessionUser | null = null;

  // Super Admin (ADM Central)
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
    };
  } else {
    // Usuário / Cliente comum
    const store = getStore();
    const mbx = store.mailboxes.find((m) => m.email.toLowerCase() === email);
    if (
      mbx &&
      (password === "cliente123" ||
        password === "moova123" ||
        password === "Corttex$$2o27@@")
    ) {
      user = {
        email: mbx.email,
        name: mbx.displayName,
        role: "USER",
        allowedMailboxes: [mbx.email],
      };
    }
  }

  if (!user) {
    return NextResponse.json({ error: "Credenciais inválidas." }, { status: 401 });
  }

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
