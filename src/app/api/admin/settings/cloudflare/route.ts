import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";

export async function GET() {
  const token = (process.env.CLOUDFLARE_API_TOKEN || "").trim();
  return NextResponse.json({
    configured: Boolean(token),
    preview: token ? `${token.slice(0, 8)}...${token.slice(-4)}` : null,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const token = String(body.apiToken || "").trim();

    if (!token) {
      return NextResponse.json({ error: "Informe um token Cloudflare válido." }, { status: 400 });
    }

    // Atualiza em runtime imediatamente (sem precisar reiniciar o servidor)
    process.env.CLOUDFLARE_API_TOKEN = token;

    // Persiste automaticamente no arquivo .env da raiz do projeto (inclusive na VPS)
    const envPath = path.join(process.cwd(), ".env");
    let content = "";
    try {
      content = await fs.readFile(envPath, "utf-8");
    } catch {
      content = "";
    }

    const line = `CLOUDFLARE_API_TOKEN="${token}"`;
    if (/^CLOUDFLARE_API_TOKEN=.*$/m.test(content)) {
      content = content.replace(/^CLOUDFLARE_API_TOKEN=.*$/m, line);
    } else {
      content = content.trimEnd() + (content.length ? "\n" : "") + line + "\n";
    }

    await fs.writeFile(envPath, content, "utf-8");

    return NextResponse.json({
      saved: true,
      configured: true,
      preview: `${token.slice(0, 8)}...${token.slice(-4)}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao salvar token no .env" },
      { status: 500 }
    );
  }
}
