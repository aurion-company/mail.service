import { NextRequest, NextResponse } from "next/server";
import { getServerSession, signSsoToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getStore } from "@/lib/store";
import { recordAuditLog } from "@/lib/audit";

async function authorizeSsoIssuer(req: NextRequest): Promise<{ actor: string } | null> {
  // 1. Sessão ativa de SUPER_ADMIN no painel AurionMail
  const session = await getServerSession();
  if (session?.role === "SUPER_ADMIN") {
    return { actor: session.email };
  }

  // 2. Integração externa via API Key (Authorization: Bearer sk_live_...)
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;

  try {
    const dbKeys = await prisma.apiKey.findMany({ where: { active: true } });
    const matchedDb = dbKeys.find((k) => token.startsWith(k.keyPrefix));
    if (matchedDb) {
      return { actor: `apikey:${matchedDb.systemSlug}` };
    }
  } catch {
    // Fallback para store em memória
  }

  const matchedMem = getStore().apiKeys.find(
    (k) => k.active && (token.startsWith(k.keyPrefix) || token === k.rawKeyPreview)
  );
  if (matchedMem) {
    return { actor: `apikey:${matchedMem.systemSlug}` };
  }

  return null;
}

export async function POST(req: NextRequest) {
  const authorized = await authorizeSsoIssuer(req);
  if (!authorized) {
    return NextResponse.json(
      { error: "Unauthorized. Requer sessão SUPER_ADMIN ou Authorization: Bearer sk_live_..." },
      { status: 401 }
    );
  }

  const body = await req.json();
  const mailbox = String(body.mailbox || "").trim().toLowerCase();

  if (!mailbox || !mailbox.includes("@")) {
    return NextResponse.json({ error: "Informe um e-mail válido em 'mailbox'" }, { status: 400 });
  }

  const token = signSsoToken(mailbox, 60);

  const origin =
    req.headers.get("origin") ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://mail.gestaocomercial360.com.br";

  await recordAuditLog({
    actor: authorized.actor,
    action: "SSO_TOKEN_ISSUED",
    entity: "auth",
    target: mailbox,
    details: { expiresInSeconds: 60 },
  });

  return NextResponse.json({
    token,
    mailbox,
    expiresInSeconds: 60,
    loginUrl: `${origin.replace(/\/+$/, "")}/inbox?mailbox=${encodeURIComponent(mailbox)}&sso=${encodeURIComponent(token)}`,
  });
}
