import { NextRequest, NextResponse } from "next/server";
import { getStore, generateApiKey } from "@/lib/store";
import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";

export async function GET() {
  try {
    const dbKeys = await prisma.apiKey.findMany({
      include: { _count: { select: { logs: true } } },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({
      apiKeys: dbKeys.map((k) => ({
        id: k.id,
        name: k.name,
        systemSlug: k.systemSlug,
        keyPrefix: k.keyPrefix,
        rawKeyPreview: `${k.keyPrefix}••••`,
        rateLimitPerMin: k.rateLimitPerMin,
        active: k.active,
        sentToday: k._count.logs,
        lastUsedAt: k.lastUsedAt?.toISOString() || null,
        createdAt: k.createdAt.toISOString(),
      })),
    });
  } catch {
    return NextResponse.json({ apiKeys: getStore().apiKeys });
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { name, systemSlug, rateLimitPerMin } = body;

  if (!name || !systemSlug) {
    return NextResponse.json({ error: "Informe nome e slug do sistema" }, { status: 400 });
  }

  const generated = generateApiKey(systemSlug);

  try {
    const created = await prisma.apiKey.create({
      data: {
        name: String(name).trim(),
        systemSlug: String(systemSlug).trim().toLowerCase(),
        keyPrefix: generated.prefix,
        keyHash: generated.hash,
        rateLimitPerMin: Number(rateLimitPerMin) || 120,
        active: true,
      },
    });
    await recordAuditLog({
      action: "APIKEY_CREATED",
      entity: "apikey",
      target: created.name,
      details: { keyPrefix: created.keyPrefix, rateLimitPerMin: created.rateLimitPerMin },
    });
    return NextResponse.json(
      {
        apiKey: {
          id: created.id,
          name: created.name,
          systemSlug: created.systemSlug,
          keyPrefix: created.keyPrefix,
          rawKeyPreview: generated.preview,
          rateLimitPerMin: created.rateLimitPerMin,
          active: created.active,
          sentToday: 0,
          lastUsedAt: null,
          createdAt: created.createdAt.toISOString(),
        },
        secretKeyOnce: generated.fullKey,
      },
      { status: 201 }
    );
  } catch {
    const store = getStore();
    const newKey = {
      id: `key_${Date.now()}`,
      name: String(name).trim(),
      systemSlug: String(systemSlug).trim().toLowerCase(),
      keyPrefix: generated.prefix,
      rawKeyPreview: generated.preview,
      rateLimitPerMin: Number(rateLimitPerMin) || 120,
      active: true,
      sentToday: 0,
      lastUsedAt: null,
      createdAt: new Date().toISOString(),
    };
    store.apiKeys.unshift(newKey);
    return NextResponse.json(
      {
        apiKey: newKey,
        secretKeyOnce: generated.fullKey,
      },
      { status: 201 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id") || "";

  try {
    const deleted = await prisma.apiKey.delete({ where: { id } });
    await recordAuditLog({
      action: "APIKEY_REVOKED",
      entity: "apikey",
      target: deleted.name,
    });
    return NextResponse.json({ deleted: true });
  } catch {
    const store = getStore();
    const idx = store.apiKeys.findIndex((k) => k.id === id);
    if (idx === -1) {
      return NextResponse.json({ error: "API Key não encontrada" }, { status: 404 });
    }
    store.apiKeys.splice(idx, 1);
    return NextResponse.json({ deleted: true });
  }
}
