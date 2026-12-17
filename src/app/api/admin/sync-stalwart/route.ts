import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { listStalwartPrincipals } from "@/lib/stalwart";
import { recordAuditLog } from "@/lib/audit";

export async function POST() {
  const [domRes, accRes] = await Promise.all([
    listStalwartPrincipals("domain"),
    listStalwartPrincipals("individual"),
  ]);

  if (!domRes.ok && !accRes.ok) {
    return NextResponse.json(
      {
        synced: false,
        error: domRes.error || accRes.error || "Falha ao conectar na API do Stalwart.",
      },
      { status: 502 }
    );
  }

  let domainsImported = 0;
  let mailboxesImported = 0;

  try {
    // Mapa id -> nome do domínio vindo do Stalwart (ex: domainId -> gestaocomercial360.com.br)
    const domainIdMap = new Map<string, string>();
    let defaultDomainName = "";

    // 1. Importa domínios válidos (sem @)
    for (const d of domRes.items) {
      const cleanDomain = d.name.trim().toLowerCase();
      if (!cleanDomain || cleanDomain.includes("@") || !cleanDomain.includes(".")) continue;
      if (d.id) domainIdMap.set(d.id, cleanDomain);
      if (!defaultDomainName) defaultDomainName = cleanDomain;

      await prisma.domain.upsert({
        where: { name: cleanDomain },
        update: { status: "ACTIVE" },
        create: {
          name: cleanDomain,
          status: "ACTIVE",
          routingEnabled: true,
          sendingEnabled: true,
          mxVerified: true,
          spfVerified: true,
          dkimVerified: true,
          dmarcVerified: true,
          lastCheckedAt: new Date(),
        },
      });
      domainsImported++;
    }

    // 2. Importa todas as contas individuais do Stalwart
    for (const acc of accRes.items) {
      let primaryEmail = (
        acc.emails?.find((e) => e.includes("@")) ||
        (acc.name.includes("@") ? acc.name : "")
      )
        .trim()
        .toLowerCase();

      // No Stalwart v1, o campo `name` pode vir só com o prefixo (ex: "fellipe") + `domainId`
      if (!primaryEmail && acc.name && !acc.name.includes("@")) {
        const resolvedDom =
          (acc.domainId ? domainIdMap.get(acc.domainId) : undefined) || defaultDomainName;
        if (resolvedDom) {
          primaryEmail = `${acc.name.trim().toLowerCase()}@${resolvedDom}`;
        }
      }

      if (!primaryEmail || !primaryEmail.includes("@")) continue;

      const [prefix, domainName] = primaryEmail.split("@");
      const dom = await prisma.domain.upsert({
        where: { name: domainName },
        update: {},
        create: {
          name: domainName,
          status: "ACTIVE",
          routingEnabled: true,
          sendingEnabled: true,
          lastCheckedAt: new Date(),
        },
      });

      const isSystem = ["relay", "noreply", "no-reply", "abuse", "postmaster", "security"].includes(
        prefix
      );
      const isTeam = ["contato", "suporte", "financeiro", "comercial"].includes(prefix);

      const quotaMb =
        acc.quota && acc.quota > 0
          ? Math.max(512, Math.round(acc.quota / (1024 * 1024)))
          : isSystem
          ? 2048
          : 10240;

      await prisma.mailbox.upsert({
        where: { email: primaryEmail },
        update: {
          displayName: acc.description || prefix,
          quotaMb,
        },
        create: {
          email: primaryEmail,
          displayName: acc.description || prefix,
          type: isSystem || isTeam ? "SHARED" : "PERSONAL",
          role: isSystem ? "SYSTEM" : isTeam ? "TEAM_INBOX" : "OWNER",
          status: "ACTIVE",
          quotaMb,
          mustChangePassword: false,
          domainId: dom.id,
        },
      });
      mailboxesImported++;
    }

    await recordAuditLog({
      action: "STALWART_SYNC",
      entity: "system",
      target: "stalwart",
      details: { domainsImported, mailboxesImported },
    });

    return NextResponse.json({
      synced: true,
      domainsImported,
      mailboxesImported,
      message: `Sincronizado com sucesso: ${domainsImported} domínio(s) e ${mailboxesImported} caixa(s) importados do Stalwart.`,
    });
  } catch (err) {
    return NextResponse.json(
      {
        synced: false,
        error: err instanceof Error ? err.message : "Erro ao salvar sincronização no PostgreSQL.",
      },
      { status: 500 }
    );
  }
}
