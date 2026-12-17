import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { prisma } from "@/lib/prisma";
import { syncDomainToCloudflare } from "@/lib/cloudflare";
import { recordAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { domainId, apiToken } = body;

  const mailHostname =
    process.env.VPS_MAIL_HOSTNAME || "stalwart.gestaocomercial360.com.br";
  const vpsPublicIp = process.env.VPS_PUBLIC_IP || "46.224.103.31";

  // 1. Tenta buscar e atualizar no PostgreSQL (Prisma)
  try {
    const dbDomain = await prisma.domain.findUnique({ where: { id: domainId } });
    if (dbDomain) {
      const result = await syncDomainToCloudflare({
        domain: dbDomain.name,
        mailHostname,
        vpsPublicIp,
        dkimSelector: dbDomain.dkimSelector,
        dkimPublicKey: dbDomain.dkimPublicKey || "",
        apiToken,
      });

      const updated = result.success
        ? await prisma.domain.update({
            where: { id: dbDomain.id },
            data: {
              mxVerified: true,
              spfVerified: true,
              dkimVerified: true,
              dmarcVerified: true,
              status: "ACTIVE",
              lastCheckedAt: new Date(),
            },
          })
        : dbDomain;

      await recordAuditLog({
        action: "CLOUDFLARE_DNS_SYNC",
        entity: "domain",
        target: dbDomain.name,
        details: {
          success: result.success,
          recordsSynced: result.records?.length ?? 0,
        },
      });

      return NextResponse.json(
        {
          ...result,
          domain: {
            ...updated,
            dkimPublicKey: updated.dkimPublicKey || "",
            lastCheckedAt: (updated.lastCheckedAt || updated.updatedAt).toISOString(),
          },
        },
        { status: result.success ? 200 : 400 }
      );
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

  const result = await syncDomainToCloudflare({
    domain: domain.name,
    mailHostname,
    vpsPublicIp,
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

  await recordAuditLog({
    action: "CLOUDFLARE_DNS_SYNC",
    entity: "domain",
    target: domain.name,
    details: { success: result.success },
  });

  return NextResponse.json(
    {
      ...result,
      domain,
    },
    { status: result.success ? 200 : 400 }
  );
}
