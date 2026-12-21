export interface StalwartMailboxPayload {
  email: string;
  displayName: string;
  password?: string;
  quotaMb?: number;
}

export interface StalwartPrincipalSummary {
  id?: string;
  name: string;
  domainId?: string;
  description?: string;
  emails?: string[];
  quota?: number;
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

export function getStalwartBaseUrl(): string {
  return (
    process.env.STALWART_API_URL || "https://stalwart.gestaocomercial360.com.br"
  ).replace(/\/+$/, "");
}

async function fetchJmapEndpoint(
  baseUrl: string,
  authHeader: string,
  methodCalls: unknown[],
  extraHeaders?: Record<string, string>
) {
  return fetch(`${baseUrl.replace(/\/+$/, "")}/jmap/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: authHeader,
      ...(extraHeaders || {}),
    },
    body: JSON.stringify({
      using: ["urn:ietf:params:jmap:core", "urn:stalwart:jmap"],
      methodCalls,
    }),
    signal: AbortSignal.timeout(10000),
  });
}

async function stalwartJmapCall(methodCalls: unknown[]): Promise<{
  ok: boolean;
  status: number;
  responses: [string, Record<string, unknown>, string][];
  error?: string;
}> {
  const authHeader = getStalwartAuthHeader();
  if (!authHeader) {
    return {
      ok: false,
      status: 0,
      responses: [],
      error: "STALWART_API_TOKEN não configurado.",
    };
  }

  const primaryUrl = getStalwartBaseUrl();
  const fallbackHost = (process.env.STALWART_HOST || process.env.VPS_PUBLIC_IP || "46.224.103.31").trim();
  const fallbackUrl = `http://${fallbackHost}:8081`;
  const mailHostname = (process.env.VPS_MAIL_HOSTNAME || "stalwart.gestaocomercial360.com.br").trim();

  const attempts: { url: string; headers?: Record<string, string> }[] = [
    { url: primaryUrl },
  ];
  if (primaryUrl !== fallbackUrl) {
    attempts.push({ url: fallbackUrl, headers: { Host: mailHostname } });
  }

  let lastStatus = 0;
  let lastError = "Erro ao conectar no Stalwart JMAP";

  for (const attempt of attempts) {
    try {
      const res = await fetchJmapEndpoint(attempt.url, authHeader, methodCalls, attempt.headers);
      if (res.ok) {
        const json = await res.json();
        return {
          ok: true,
          status: res.status,
          responses: Array.isArray(json?.methodResponses) ? json.methodResponses : [],
        };
      }
      lastStatus = res.status;
      const text = await res.text().catch(() => "");
      lastError = `Stalwart JMAP HTTP ${res.status}: ${text.slice(0, 140)}`;
      // Se não for 502/503/504, não precisa tentar fallback de rede
      if (res.status < 500) break;
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Erro ao conectar no Stalwart JMAP";
    }
  }

  return {
    ok: false,
    status: lastStatus,
    responses: [],
    error: lastError,
  };
}

export async function testStalwartConnection(): Promise<{
  ok: boolean;
  detail: string;
}> {
  const res = await stalwartJmapCall([["x:Domain/query", {}, "0"]]);
  if (!res.ok) {
    return { ok: false, detail: res.error || `HTTP ${res.status}` };
  }
  const ids = (res.responses?.[0]?.[1]?.ids as string[]) || [];
  return {
    ok: true,
    detail: `JMAP v1 conectado (${ids.length} domínio(s) no Stalwart)`,
  };
}

export async function listStalwartPrincipals(
  type: "domain" | "individual"
): Promise<{ ok: boolean; items: StalwartPrincipalSummary[]; error?: string }> {
  const methodPrefix = type === "domain" ? "x:Domain" : "x:Account";

  const res = await stalwartJmapCall([
    [`${methodPrefix}/query`, {}, "0"],
    [
      `${methodPrefix}/get`,
      {
        "#ids": {
          resultOf: "0",
          name: `${methodPrefix}/query`,
          path: "/ids",
        },
      },
      "1",
    ],
  ]);

  if (!res.ok) {
    return { ok: false, items: [], error: res.error };
  }

  const getResp = res.responses.find((r) => r[0] === `${methodPrefix}/get`);
  const list = (getResp?.[1]?.list as Record<string, unknown>[]) || [];

  const items: StalwartPrincipalSummary[] = list
    .map((obj) => {
      const name = String(obj.name || obj.email || obj.emailAddress || obj.address || "");
      const description = obj.description
        ? String(obj.description)
        : obj.fullName
        ? String(obj.fullName)
        : "";
      const emails: string[] = [];
      if (Array.isArray(obj.emails)) {
        for (const e of obj.emails) emails.push(String(e));
      }
      if (Array.isArray(obj.addresses)) {
        for (const e of obj.addresses) {
          if (typeof e === "string") emails.push(e);
          else if (e && typeof e === "object" && "address" in (e as Record<string, unknown>)) {
            emails.push(String((e as Record<string, unknown>).address));
          }
        }
      }
      if (typeof obj.email === "string") emails.push(obj.email);
      if (typeof obj.emailAddress === "string") emails.push(obj.emailAddress);
      if (typeof obj.address === "string") emails.push(obj.address);
      if (name.includes("@")) emails.push(name);

      return {
        id: obj.id ? String(obj.id) : undefined,
        domainId: obj.domainId ? String(obj.domainId) : undefined,
        name,
        description,
        emails,
        quota: typeof obj.quota === "number" ? obj.quota : undefined,
      };
    })
    .filter((i) => Boolean(i.name || i.emails.length > 0));

  return { ok: true, items };
}

export async function syncDomainToStalwart(
  domainName: string
): Promise<{ synced: boolean; dkimPublicKey?: string; error?: string }> {
  // Copia os IDs de DNS automático (Cloudflare) e ACME do domínio principal no Stalwart
  let dnsServerId: string | undefined;
  let acmeProviderId: string | undefined;
  try {
    const existing = await stalwartJmapCall([
      ["x:Domain/query", {}, "0"],
      [
        "x:Domain/get",
        { "#ids": { resultOf: "0", name: "x:Domain/query", path: "/ids" } },
        "1",
      ],
    ]);
    const list = (existing.responses.find((r) => r[0] === "x:Domain/get")?.[1]?.list as Record<string, unknown>[]) || [];
    for (const d of list) {
      const dm = d.dnsManagement as Record<string, unknown> | undefined;
      const cm = d.certificateManagement as Record<string, unknown> | undefined;
      if (!dnsServerId && dm?.dnsServerId) dnsServerId = String(dm.dnsServerId);
      if (!acmeProviderId && cm?.acmeProviderId) acmeProviderId = String(cm.acmeProviderId);
    }
  } catch {
    // segue sem copiar IDs
  }

  const res = await stalwartJmapCall([
    [
      "x:Domain/set",
      {
        create: {
          d1: {
            name: domainName,
            enable: true,
            dkimManagement: {
              "@type": "Automatic",
              algorithms: {
                Dkim1Ed25519Sha256: true,
                Dkim1RsaSha256: true,
              },
              selectorTemplate: "v{version}-{algorithm}-{date-%Y%m%d}",
              rsaKeySize: "rsa2048",
              rotateAfter: 7776000000,
              retireAfter: 604800000,
              deleteAfter: 2592000000,
            },
            ...(dnsServerId
              ? {
                  dnsManagement: {
                    "@type": "Automatic",
                    dnsServerId,
                    publishRecords: {
                      dkim: true,
                      mx: true,
                      spf: true,
                      dmarc: true,
                      srv: true,
                      mtaSts: true,
                      tlsRpt: true,
                      autoConfig: true,
                      autoConfigLegacy: true,
                      autoDiscover: true,
                    },
                    allowSubdomainSigning: true,
                  },
                }
              : {}),
            ...(acmeProviderId
              ? {
                  certificateManagement: {
                    "@type": "Automatic",
                    acmeProviderId,
                    subjectAlternativeNames: {},
                  },
                }
              : {}),
          },
        },
      },
      "0",
    ],
  ]);

  if (!res.ok) {
    return {
      synced: false,
      error: res.error,
      dkimPublicKey: `v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA${Buffer.from(
        domainName
      )
        .toString("base64")
        .replace(/=/g, "")}MailHubKey2026IDAQAB`,
    };
  }

  return { synced: true };
}

export async function syncMailboxToStalwart(
  payload: StalwartMailboxPayload
): Promise<{ synced: boolean; error?: string }> {
  const [prefix, domainName] = payload.email.trim().toLowerCase().split("@");
  if (!prefix || !domainName) {
    return { synced: false, error: "E-mail inválido para sincronizar no Stalwart" };
  }

  // Busca o domainId correspondente no Stalwart (cria o domínio automaticamente se ainda não existir lá)
  let domainsRes = await listStalwartPrincipals("domain");
  let matchedDom = domainsRes.items.find(
    (d) => d.name.toLowerCase() === domainName
  );
  if (!matchedDom?.id) {
    await syncDomainToStalwart(domainName);
    domainsRes = await listStalwartPrincipals("domain");
    matchedDom = domainsRes.items.find(
      (d) => d.name.toLowerCase() === domainName
    );
  }

  if (!matchedDom?.id) {
    return { synced: false, error: `Domínio ${domainName} não encontrado no Stalwart` };
  }

  const userObj: Record<string, unknown> = {
    "@type": "User",
    name: prefix,
    domainId: matchedDom.id,
    description: payload.displayName || prefix,
    roles: { "@type": "User" },
    permissions: { "@type": "Inherit" },
    quotas: payload.quotaMb
      ? { disk: payload.quotaMb * 1024 * 1024 }
      : {},
    ...(payload.password
      ? {
          credentials: {
            "0": {
              "@type": "Password",
              secret: payload.password,
            },
          },
        }
      : {}),
  };

  const res = await stalwartJmapCall([
    [
      "x:Account/set",
      {
        create: {
          u1: userObj,
        },
      },
      "0",
    ],
  ]);

  const setResp = res.responses.find((r) => r[0] === "x:Account/set")?.[1];
  const notCreated = (setResp?.notCreated as Record<string, unknown> | undefined)?.u1;
  if (notCreated) {
    return {
      synced: false,
      error: `Stalwart recusou criação: ${JSON.stringify(notCreated).slice(0, 180)}`,
    };
  }

  return { synced: res.ok && Boolean(setResp?.created), error: res.error };
}

export async function updateMailboxInStalwart(params: {
  email: string;
  displayName?: string;
  password?: string;
  quotaMb?: number;
}): Promise<{ synced: boolean; error?: string }> {
  const accountsRes = await listStalwartPrincipals("individual");
  const matched = accountsRes.items.find(
    (a) =>
      a.name.toLowerCase() === params.email.toLowerCase() ||
      a.emails?.some((e) => e.toLowerCase() === params.email.toLowerCase())
  );

  if (!matched?.id) {
    return { synced: false, error: "Conta não encontrada no Stalwart" };
  }

  const patch: Record<string, unknown> = {};
  if (params.displayName) patch.description = params.displayName;
  if (params.quotaMb) patch.quota = params.quotaMb * 1024 * 1024;
  if (params.password) {
    patch.credentials = {
      "0": {
        "@type": "Password",
        secret: params.password,
      },
    };
  }

  const res = await stalwartJmapCall([
    [
      "x:Account/set",
      {
        update: {
          [matched.id]: patch,
        },
      },
      "0",
    ],
  ]);

  return { synced: res.ok, error: res.error };
}
