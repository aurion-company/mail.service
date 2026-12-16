import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { syncDomainToStalwart } from "@/lib/stalwart";

export async function GET() {
  const store = getStore();
  return NextResponse.json({
    domains: store.domains,
    vpsPublicIp: process.env.VPS_PUBLIC_IP || "185.209.176.42",
    mailHostname: process.env.VPS_MAIL_HOSTNAME || "mail.gestaocomercial360.com.br",
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const rawName = String(body.name || "").trim().toLowerCase();

  if (!rawName || !rawName.includes(".")) {
    return NextResponse.json({ error: "Domínio inválido" }, { status: 400 });
  }

  const store = getStore();
  if (store.domains.some((d) => d.name === rawName)) {
    return NextResponse.json({ error: "Domínio já cadastrado" }, { status: 409 });
  }

  const stalwart = await syncDomainToStalwart(rawName);
  const newDomain = {
    id: `dom_${Date.now()}`,
    name: rawName,
    status: "PENDING" as const,
    routingEnabled: true,
    sendingEnabled: true,
    mxVerified: false,
    spfVerified: false,
    dkimVerified: false,
    dmarcVerified: false,
    dkimSelector: "mailhub",
    dkimPublicKey:
      stalwart.dkimPublicKey ||
      `v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA${Buffer.from(rawName).toString("base64").replace(/=/g, "")}MailHubIDAQAB`,
    lastCheckedAt: new Date().toISOString(),
  };

  store.domains.unshift(newDomain);
  return NextResponse.json({ domain: newDomain, stalwartSynced: stalwart.synced }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const store = getStore();
  const idx = store.domains.findIndex((d) => d.id === id);
  if (idx === -1) {
    return NextResponse.json({ error: "Domínio não encontrado" }, { status: 404 });
  }
  store.domains.splice(idx, 1);
  return NextResponse.json({ deleted: true });
}
