export interface CloudflareSyncResult {
  success: boolean;
  zoneId?: string;
  error?: string;
  records: {
    type: string;
    name: string;
    action: "created" | "updated" | "error";
    detail?: string;
  }[];
}

interface CfDnsRecordInput {
  type: "MX" | "TXT";
  name: string;
  content: string;
  priority?: number;
  ttl?: number;
}

const CF_API = "https://api.cloudflare.com/client/v4";

async function cfFetch(path: string, token: string, init?: RequestInit) {
  const res = await fetch(`${CF_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  return res.json();
}

async function upsertRecord(
  zoneId: string,
  token: string,
  record: CfDnsRecordInput
): Promise<{ action: "created" | "updated" | "error"; detail?: string }> {
  try {
    const query = new URLSearchParams({
      type: record.type,
      name: record.name,
    });
    const listData = await cfFetch(`/zones/${zoneId}/dns_records?${query.toString()}`, token);

    if (!listData.success) {
      return {
        action: "error",
        detail: listData.errors?.[0]?.message || "Erro ao consultar registros",
      };
    }

    const matching = (listData.result || []).filter((r: { id: string; type: string; content: string }) => {
      if (record.type === "MX") return true;
      const clean = (r.content || "").replace(/^"|"$/g, "");
      if (record.content.startsWith("v=spf1")) return clean.includes("v=spf1");
      if (record.content.startsWith("v=DKIM1")) return clean.includes("v=DKIM1");
      if (record.content.startsWith("v=DMARC1")) return clean.includes("v=DMARC1");
      if (record.content.startsWith("v=BIMI1")) return clean.includes("v=BIMI1");
      return false;
    });

    const existing = matching[0];
    const duplicates = matching.slice(1);

    const payload = {
      type: record.type,
      name: record.name,
      content: record.content,
      ttl: record.ttl || 3600,
      proxied: false, // Obrigatório DNS Only para registros de e-mail
      ...(record.priority !== undefined ? { priority: record.priority } : {}),
    };

    if (existing?.id) {
      const upd = await cfFetch(`/zones/${zoneId}/dns_records/${existing.id}`, token, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      // Remove automaticamente quaisquer duplicados (evita SPF/DMARC PermError!)
      for (const dup of duplicates) {
        await cfFetch(`/zones/${zoneId}/dns_records/${dup.id}`, token, { method: "DELETE" });
      }
      if (!upd.success) {
        return { action: "error", detail: upd.errors?.[0]?.message || "Falha ao atualizar" };
      }
      return { action: "updated" };
    }

    const crt = await cfFetch(`/zones/${zoneId}/dns_records`, token, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!crt.success) {
      return { action: "error", detail: crt.errors?.[0]?.message || "Falha ao criar" };
    }
    return { action: "created" };
  } catch (err) {
    return {
      action: "error",
      detail: err instanceof Error ? err.message : "Erro de rede com Cloudflare",
    };
  }
}

export async function syncDomainToCloudflare(params: {
  domain: string;
  mailHostname: string;
  vpsPublicIp: string;
  dkimSelector: string;
  dkimPublicKey: string;
  apiToken?: string;
}): Promise<CloudflareSyncResult> {
  const token = (params.apiToken || process.env.CLOUDFLARE_API_TOKEN || "").trim();

  if (!token) {
    return {
      success: false,
      error:
        "CLOUDFLARE_API_TOKEN não configurado. Clique em 'Token Cloudflare' no topo ou adicione CLOUDFLARE_API_TOKEN no arquivo .env.",
      records: [],
    };
  }

  // 1. Buscar Zone ID pelo nome do domínio
  const zoneRes = await cfFetch(
    `/zones?name=${encodeURIComponent(params.domain)}`,
    token
  );

  if (!zoneRes.success) {
    return {
      success: false,
      error: zoneRes.errors?.[0]?.message || "Token Cloudflare inválido ou sem permissão Zone:Read.",
      records: [],
    };
  }

  const zone = zoneRes.result?.[0];
  if (!zone?.id) {
    return {
      success: false,
      error: `Zona '${params.domain}' não encontrada na sua conta Cloudflare.`,
      records: [],
    };
  }

  const desiredRecords: CfDnsRecordInput[] = [
    {
      type: "MX",
      name: params.domain,
      content: params.mailHostname,
      priority: 10,
    },
    {
      type: "TXT",
      name: params.domain,
      content: `v=spf1 mx ip4:${params.vpsPublicIp} -all`,
    },
    {
      type: "TXT",
      name: `${params.dkimSelector}._domainkey.${params.domain}`,
      content: params.dkimPublicKey,
    },
    {
      type: "TXT",
      name: `_dmarc.${params.domain}`,
      content: `v=DMARC1; p=quarantine; rua=mailto:postmaster@${params.domain}`,
    },
    {
      type: "TXT",
      name: `default._bimi.${params.domain}`,
      content: `v=BIMI1; l=https://mail.gestaocomercial360.com.br/api/bimi/${params.domain}; a=;`,
    },
  ];

  const results: CloudflareSyncResult["records"] = [];
  for (const rec of desiredRecords) {
    const r = await upsertRecord(zone.id, token, rec);
    results.push({
      type: rec.type,
      name: rec.name,
      action: r.action,
      detail: r.detail,
    });
  }

  const hasError = results.some((r) => r.action === "error");

  return {
    success: !hasError,
    zoneId: zone.id,
    records: results,
    error: hasError ? "Alguns registros falharam ao sincronizar com o Cloudflare." : undefined,
  };
}
