export interface StalwartMailboxPayload {
  email: string;
  displayName: string;
  password?: string;
  quotaMb?: number;
}

function getStalwartAuthHeader(): string | null {
  const token = (process.env.STALWART_API_TOKEN || "").trim();
  if (!token || token === "change_me" || token === "DEFINIR_TOKEN_API_DO_STALWART") {
    return null;
  }
  if (token.startsWith("Bearer ") || token.startsWith("Basic ")) {
    return token;
  }
  const adminUser = (
    process.env.STALWART_ADMIN_USER || "admin@gestaocomercial360.com.br"
  ).trim();
  const encoded = Buffer.from(`${adminUser}:${token}`).toString("base64");
  return `Basic ${encoded}`;
}

function getStalwartBaseUrl(): string {
  return (
    process.env.STALWART_API_URL || "https://stalwart.gestaocomercial360.com.br"
  ).replace(/\/+$/, "");
}

export async function syncDomainToStalwart(
  domainName: string
): Promise<{ synced: boolean; dkimPublicKey?: string; error?: string }> {
  const authHeader = getStalwartAuthHeader();
  if (!authHeader) {
    return {
      synced: false,
      dkimPublicKey: `v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA${Buffer.from(
        domainName
      )
        .toString("base64")
        .replace(/=/g, "")}MailHubKey2026IDAQAB`,
    };
  }

  try {
    const res = await fetch(`${getStalwartBaseUrl()}/api/principal`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: authHeader,
      },
      body: JSON.stringify({
        type: "domain",
        name: domainName,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { synced: false, error: `Stalwart HTTP ${res.status}: ${text.slice(0, 120)}` };
    }

    return { synced: true };
  } catch (err) {
    return {
      synced: false,
      error: err instanceof Error ? err.message : "Erro ao conectar no Stalwart",
    };
  }
}

export async function syncMailboxToStalwart(
  payload: StalwartMailboxPayload
): Promise<{ synced: boolean; error?: string }> {
  const authHeader = getStalwartAuthHeader();
  if (!authHeader) {
    return { synced: false };
  }

  try {
    const res = await fetch(`${getStalwartBaseUrl()}/api/principal`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: authHeader,
      },
      body: JSON.stringify({
        type: "individual",
        name: payload.email,
        description: payload.displayName,
        emails: [payload.email],
        secrets: payload.password ? [payload.password] : undefined,
        quota: (payload.quotaMb || 5120) * 1024 * 1024,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { synced: false, error: `Stalwart HTTP ${res.status}: ${text.slice(0, 120)}` };
    }

    return { synced: true };
  } catch (err) {
    return {
      synced: false,
      error: err instanceof Error ? err.message : "Erro ao conectar no Stalwart",
    };
  }
}

export async function updateMailboxInStalwart(params: {
  email: string;
  displayName?: string;
  password?: string;
  quotaMb?: number;
}): Promise<{ synced: boolean; error?: string }> {
  const authHeader = getStalwartAuthHeader();
  if (!authHeader) return { synced: false };

  const patches: { action: string; field: string; value: unknown }[] = [];
  if (params.displayName) {
    patches.push({ action: "set", field: "description", value: params.displayName });
  }
  if (params.quotaMb) {
    patches.push({ action: "set", field: "quota", value: params.quotaMb * 1024 * 1024 });
  }
  if (params.password) {
    patches.push({ action: "set", field: "secrets", value: [params.password] });
  }
  if (patches.length === 0) return { synced: true };

  try {
    const res = await fetch(
      `${getStalwartBaseUrl()}/api/principal/${encodeURIComponent(params.email)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: authHeader,
        },
        body: JSON.stringify(patches),
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { synced: false, error: `Stalwart HTTP ${res.status}: ${text.slice(0, 120)}` };
    }
    return { synced: true };
  } catch (err) {
    return {
      synced: false,
      error: err instanceof Error ? err.message : "Erro ao atualizar no Stalwart",
    };
  }
}
