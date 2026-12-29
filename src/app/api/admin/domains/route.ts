import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { prisma } from "@/lib/prisma";
import { syncDomainToStalwart } from "@/lib/stalwart";
import { recordAuditLog } from "@/lib/audit";

export async function GET() {
  const vpsPublicIp = process.env.VPS_PUBLIC_IP || "46.224.103.31";
  const mailHostname = process.env.VPS_MAIL_HOSTNAME || "stalwart.gestaocomercial360.com.br";

  try {
    const dbDomains = await prisma.domain.findMany({ orderBy: { createdAt: "desc" } });
    return NextResponse.json({
      domains: dbDomains.map((d) => ({
        ...d,
        dkimPublicKey: d.dkimPublicKey || "",
        lastCheckedAt: (d.lastCheckedAt || d.updatedAt).toISOString(),
      })),
      vpsPublicIp,
      mailHostname,
    });
  } catch {
    return NextResponse.json({
      domains: getStore().domains,
      vpsPublicIp,
      mailHostname,
    });
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const rawName = String(body.name || "").trim().toLowerCase();
  const brandName = body.brandName ? String(body.brandName).trim() : null;
  const logoUrl = body.logoUrl ? String(body.logoUrl).trim() : null;
  const isInternal = Boolean(body.isInternal);

  if (!rawName || !rawName.includes(".")) {
    return NextResponse.json({ error: "Domínio inválido" }, { status: 400 });
  }

  const stalwart = await syncDomainToStalwart(rawName);
  const dkimPublicKey =
    stalwart.dkimPublicKey ||
    `v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA${Buffer.from(rawName).toString("base64").replace(/=/g, "")}MailHubIDAQAB`;

  try {
    const created = await prisma.domain.create({
      data: {
        name: rawName,
        brandName,
        logoUrl,
        isInternal,
        status: "PENDING",
        routingEnabled: true,
        sendingEnabled: true,
        dkimSelector: "mailhub",
        dkimPublicKey,
        lastCheckedAt: new Date(),
      },
    });
    await recordAuditLog({
      action: "DOMAIN_CREATED",
      entity: "domain",
      target: rawName,
      details: { brandName, hasLogo: Boolean(logoUrl), stalwartSynced: stalwart.synced },
    });
    return NextResponse.json(
      {
        domain: {
          ...created,
          dkimPublicKey: created.dkimPublicKey || "",
          lastCheckedAt: (created.lastCheckedAt || created.createdAt).toISOString(),
        },
        stalwartSynced: stalwart.synced,
      },
      { status: 201 }
    );
  } catch {
    const store = getStore();
    if (store.domains.some((d) => d.name === rawName)) {
      return NextResponse.json({ error: "Domínio já cadastrado" }, { status: 409 });
    }
    const newDomain = {
      id: `dom_${Date.now()}`,
      name: rawName,
      brandName,
      logoUrl,
      status: "PENDING" as const,
      routingEnabled: true,
      sendingEnabled: true,
      mxVerified: false,
      spfVerified: false,
      dkimVerified: false,
      dmarcVerified: false,
      dkimSelector: "mailhub",
      dkimPublicKey,
      lastCheckedAt: new Date().toISOString(),
    };
    store.domains.unshift(newDomain);
    return NextResponse.json({ domain: newDomain, stalwartSynced: stalwart.synced }, { status: 201 });
  }
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  const { id, brandName, logoUrl, isInternal } = body;

  if (!id) {
    return NextResponse.json({ error: "ID do domínio obrigatório" }, { status: 400 });
  }

  const updateData: { brandName?: string | null; logoUrl?: string | null; isInternal?: boolean } = {};
  if ("brandName" in body) {
    updateData.brandName = brandName ? String(brandName).trim() : null;
  }
  if ("logoUrl" in body) {
    updateData.logoUrl = logoUrl ? String(logoUrl).trim() : null;
  }
  if (typeof isInternal === "boolean") {
    updateData.isInternal = isInternal;
  }

  try {
    const updated = await prisma.domain.update({
      where: { id },
      data: updateData,
    });
    await recordAuditLog({
      action: typeof isInternal === "boolean" && !("brandName" in body) && !("logoUrl" in body)
        ? "DOMAIN_PRIVACY_UPDATED"
        : "DOMAIN_BRANDING_UPDATED",
      entity: "domain",
      target: updated.name,
      details: updateData,
    });
    return NextResponse.json({
      domain: {
        ...updated,
        dkimPublicKey: updated.dkimPublicKey || "",
        lastCheckedAt: (updated.lastCheckedAt || updated.updatedAt).toISOString(),
      },
    });
  } catch {
    const store = getStore();
    const dom = store.domains.find((d) => d.id === id);
    if (!dom) {
      return NextResponse.json({ error: "Domínio não encontrado" }, { status: 404 });
    }
    if ("brandName" in updateData) dom.brandName = updateData.brandName;
    if ("logoUrl" in updateData) dom.logoUrl = updateData.logoUrl;
    if (typeof updateData.isInternal === "boolean") dom.isInternal = updateData.isInternal;
    return NextResponse.json({ domain: dom });
  }
}

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id") || "";

  try {
    const deleted = await prisma.domain.delete({ where: { id } });
    await recordAuditLog({
      action: "DOMAIN_DELETED",
      entity: "domain",
      target: deleted.name,
    });
    return NextResponse.json({ deleted: true });
  } catch {
    const store = getStore();
    const idx = store.domains.findIndex((d) => d.id === id);
    if (idx === -1) {
      return NextResponse.json({ error: "Domínio não encontrado" }, { status: 404 });
    }
    store.domains.splice(idx, 1);
    return NextResponse.json({ deleted: true });
  }
}
