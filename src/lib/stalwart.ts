export interface StalwartMailboxPayload {
  email: string;
  displayName: string;
  password?: string;
  quotaMb?: number;
}

const STALWART_API_URL = process.env.STALWART_API_URL || "http://127.0.0.1:8080";
const STALWART_API_TOKEN = process.env.STALWART_API_TOKEN || "";

export async function syncDomainToStalwart(domainName: string): Promise<{ synced: boolean; dkimPublicKey?: string }> {
  if (!STALWART_API_TOKEN || STALWART_API_TOKEN === "change_me") {
    return {
      synced: false,
      dkimPublicKey: `v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA${Buffer.from(domainName).toString("base64").replace(/=/g, "")}MailHubKey2026IDAQAB`,
    };
  }

  try {
    const res = await fetch(`${STALWART_API_URL}/api/principal`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${STALWART_API_TOKEN}`,
      },
      body: JSON.stringify({
        type: "domain",
        name: domainName,
      }),
      signal: AbortSignal.timeout(4000),
    });

    return { synced: res.ok };
  } catch {
    return { synced: false };
  }
}

export async function syncMailboxToStalwart(payload: StalwartMailboxPayload): Promise<{ synced: boolean }> {
  if (!STALWART_API_TOKEN || STALWART_API_TOKEN === "change_me") {
    return { synced: false };
  }

  try {
    const res = await fetch(`${STALWART_API_URL}/api/principal`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${STALWART_API_TOKEN}`,
      },
      body: JSON.stringify({
        type: "individual",
        name: payload.email,
        description: payload.displayName,
        emails: [payload.email],
        secrets: payload.password ? [payload.password] : undefined,
        quota: (payload.quotaMb || 5120) * 1024 * 1024,
      }),
      signal: AbortSignal.timeout(4000),
    });

    return { synced: res.ok };
  } catch {
    return { synced: false };
  }
}
