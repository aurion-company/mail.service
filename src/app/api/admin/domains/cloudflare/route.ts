import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { syncDomainToCloudflare } from "@/lib/cloudflare";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { domainId, apiToken } = body;

  const store = getStore();
  const domain = store.domains.find((d) => d.id === domainId);

  if (!domain) {
    return NextResponse.json({ error: "Domínio não encontrado" }, { status: 404 });
  }

  const result = await syncDomainToCloudflare({
    domain: domain.name,
    mailHostname: process.env.VPS_MAIL_HOSTNAME || "mail.gestaocomercial360.com.br",
    vpsPublicIp: process.env.VPS_PUBLIC_IP || "185.209.176.42",
    dkimSelector: domain.dkimSelector,
    dkimPublicKey: domain.dkimPublicKey,
    apiToken,
  });

  if (result.success) {
    domain.mxVerified = true;
    domain.spfVerified = true;
    domain.dkimVerified = true;
    domain.dmarcVerified = true;
    domain.status = "ACTIVE";
    domain.lastCheckedAt = new Date().toISOString();
  }

  return NextResponse.json(
    {
      ...result,
      domain,
    },
    { status: result.success ? 200 : 400 }
  );
}
