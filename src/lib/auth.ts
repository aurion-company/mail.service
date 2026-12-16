import crypto from "crypto";
import { cookies } from "next/headers";

export type UserRole = "SUPER_ADMIN" | "USER";

export interface SessionUser {
  email: string;
  name: string;
  role: UserRole;
  allowedMailboxes: string[]; // ["*"] para SUPER_ADMIN
}

export const SESSION_COOKIE_NAME = "mailhub_session";

function getSecret(): string {
  return process.env.SSO_SECRET || "super_secret_sso_key_change_in_prod";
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

export async function getServerSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
