import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { prisma } from "@/lib/prisma";
import { verifyDomainDns } from "@/lib/dns";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { domainId } = body;

  // 1. Tenta buscar e atualizar no PostgreSQL (Prisma)
  try {
    const dbDomain = await prisma.domain.findUnique({ where: { id: domainId } });
    if (dbDomain) {
      const result = await verifyDomainDns(dbDomain.name, dbDomain.dkimSelector);
      const updated = await prisma.domain.update({
        where: { id: dbDomain.id },
        data: {
          mxVerified: result.mx.found,
          spfVerified: result.spf.found,
          dkimVerified: result.dkim.found,
          dmarcVerified: result.dmarc.found,
          lastCheckedAt: new Date(result.checkedAt),
          status: result.mx.found && result.spf.found ? "ACTIVE" : "PENDING",
        },
      });

      return NextResponse.json({
        domain: {
          ...updated,
          dkimPublicKey: updated.dkimPublicKey || "",
          lastCheckedAt: (updated.lastCheckedAt || updated.updatedAt).toISOString(),
        },
        dnsDetails: result,
      });
    }
  } catch {
    // Fallback em memória
  }

  // 2. Fallback para store em memória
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
