import crypto from "crypto";
import { cookies } from "next/headers";

export type UserRole = "SUPER_ADMIN" | "USER";

export interface SessionUser {
  email: string;
  name: string;
  role: UserRole;
  allowedMailboxes: string[]; // ["*"] para SUPER_ADMIN
  mustChangePassword?: boolean;
}

export const SESSION_COOKIE_NAME = "mailhub_session";

function getSecret(): string {
  return process.env.SSO_SECRET || "super_secret_sso_key_change_in_prod";
}

export function hashPassword(password: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(password)
    .digest("hex");
}

export function verifyPassword(password: string, hash: string | null | undefined): boolean {
  if (!hash) return false;
  return hashPassword(password) === hash;
}

export function signSession(user: SessionUser): string {
  const payload = Buffer.from(JSON.stringify(user)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionUser | null {
  if (!token || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  const expectedSig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("base64url");

  if (sig !== expectedSig) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8")) as SessionUser;
    if (!parsed.email || !parsed.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

// Token SSO stateless (HMAC-SHA256) com expiração de 60s — funciona mesmo em múltiplos containers
export function signSsoToken(mailbox: string, ttlSeconds = 60): string {
  const data = {
    mailbox: mailbox.toLowerCase().trim(),
    exp: Date.now() + ttlSeconds * 1000,
    nonce: crypto.randomBytes(6).toString("hex"),
  };
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(`sso:${payload}`)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySsoToken(token: string | undefined | null): { mailbox: string } | null {
  if (!token || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  const expectedSig = crypto
    .createHmac("sha256", getSecret())
    .update(`sso:${payload}`)
    .digest("base64url");

  if (sig !== expectedSig) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8")) as {
      mailbox: string;
      exp: number;
    };
    if (!parsed.mailbox || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return { mailbox: parsed.mailbox };
  } catch {
    return null;
  }
}

export async function getServerSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
