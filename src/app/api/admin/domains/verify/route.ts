import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { verifyDomainDns } from "@/lib/dns";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { domainId } = body;
  const store = getStore();
  const domain = store.domains.find((d) => d.id === domainId);

  if (!domain) {
    return NextResponse.json({ error: "Domínio não encontrado" }, { status: 404 });
  }

  const result = await verifyDomainDns(domain.name, domain.dkimSelector);

  domain.mxVerified = result.mx.found;
  domain.spfVerified = result.spf.found;
  domain.dkimVerified = result.dkim.found;
  domain.dmarcVerified = result.dmarc.found;
  domain.lastCheckedAt = result.checkedAt;
  domain.status =
    result.mx.found && result.spf.found ? "ACTIVE" : "PENDING";

  return NextResponse.json({
    domain,
    dnsDetails: result,
  });
}
