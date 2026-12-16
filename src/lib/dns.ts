import dns from "dns/promises";

export interface DnsCheckResult {
  domain: string;
  mx: { found: boolean; records: string[] };
  spf: { found: boolean; record: string | null };
  dkim: { found: boolean; record: string | null; selector: string };
  dmarc: { found: boolean; record: string | null };
  checkedAt: string;
}

export async function verifyDomainDns(domain: string, dkimSelector = "mailhub"): Promise<DnsCheckResult> {
  const checkedAt = new Date().toISOString();

  // 1. MX
  let mxRecords: string[] = [];
  try {
    const mx = await dns.resolveMx(domain);
    mxRecords = mx
      .sort((a, b) => a.priority - b.priority)
      .map((r) => `${r.priority} ${r.exchange}`);
  } catch {
    mxRecords = [];
  }

  // 2. SPF (TXT no domínio raiz)
  let spfRecord: string | null = null;
  try {
    const txt = await dns.resolveTxt(domain);
    const flat = txt.map((parts) => parts.join(""));
    spfRecord = flat.find((t) => t.toLowerCase().startsWith("v=spf1")) ?? null;
  } catch {
    spfRecord = null;
  }

  // 3. DKIM (TXT em <selector>._domainkey.<domain>)
  let dkimRecord: string | null = null;
  try {
    const txt = await dns.resolveTxt(`${dkimSelector}._domainkey.${domain}`);
    const flat = txt.map((parts) => parts.join(""));
    dkimRecord = flat.find((t) => t.toLowerCase().includes("v=dkim1")) ?? null;
  } catch {
    dkimRecord = null;
  }

  // 4. DMARC (TXT em _dmarc.<domain>)
  let dmarcRecord: string | null = null;
  try {
    const txt = await dns.resolveTxt(`_dmarc.${domain}`);
    const flat = txt.map((parts) => parts.join(""));
    dmarcRecord = flat.find((t) => t.toLowerCase().startsWith("v=dmarc1")) ?? null;
  } catch {
    dmarcRecord = null;
  }

  return {
    domain,
    mx: { found: mxRecords.length > 0, records: mxRecords },
    spf: { found: Boolean(spfRecord), record: spfRecord },
    dkim: { found: Boolean(dkimRecord), record: dkimRecord, selector: dkimSelector },
    dmarc: { found: Boolean(dmarcRecord), record: dmarcRecord },
    checkedAt,
  };
}
