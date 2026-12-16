import { NextRequest, NextResponse } from "next/server";
import { getStore, generateApiKey } from "@/lib/store";

export async function GET() {
  const store = getStore();
  return NextResponse.json({ apiKeys: store.apiKeys });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { name, systemSlug, rateLimitPerMin } = body;

  if (!name || !systemSlug) {
    return NextResponse.json({ error: "Informe nome e slug do sistema" }, { status: 400 });
  }

  const store = getStore();
  const generated = generateApiKey(systemSlug);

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

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const store = getStore();
  const idx = store.apiKeys.findIndex((k) => k.id === id);
  if (idx === -1) {
    return NextResponse.json({ error: "API Key não encontrada" }, { status: 404 });
  }
  store.apiKeys.splice(idx, 1);
  return NextResponse.json({ deleted: true });
}
