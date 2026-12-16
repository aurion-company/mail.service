import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { prisma } from "@/lib/prisma";
import { getRedisConnection } from "@/lib/queue";

interface ServiceCheck {
  id: string;
  name: string;
  ok: boolean;
  latencyMs: number;
  detail: string;
}

export async function GET() {
  const checks: ServiceCheck[] = [];

  // 1. PostgreSQL (Prisma)
  {
    const t0 = Date.now();
    try {
      await prisma.$queryRaw`SELECT 1`;
      const [d, m, l] = await Promise.all([
        prisma.domain.count(),
        prisma.mailbox.count(),
        prisma.emailLog.count(),
      ]);
      checks.push({
        id: "postgres",
        name: "PostgreSQL 16 (Prisma)",
        ok: true,
        latencyMs: Date.now() - t0,
        detail: `Conectado (${d} domínios · ${m} mailboxes · ${l} logs)`,
      });
    } catch (err) {
      checks.push({
        id: "postgres",
        name: "PostgreSQL 16 (Prisma)",
        ok: false,
        latencyMs: Date.now() - t0,
        detail: err instanceof Error ? err.message.slice(0, 90) : "Falha de conexão",
      });
    }
  }

  // 2. Redis (BullMQ)
  {
    const t0 = Date.now();
    try {
      const conn = getRedisConnection();
      if (!conn) throw new Error("REDIS_URL não configurado");
      if (conn.status === "wait") await conn.connect();
      const pong = await conn.ping();
      checks.push({
        id: "redis",
        name: "Redis 8 (BullMQ)",
        ok: pong === "PONG",
        latencyMs: Date.now() - t0,
        detail: pong === "PONG" ? "PONG · Fila pronta" : `Resposta: ${pong}`,
      });
    } catch (err) {
      checks.push({
        id: "redis",
        name: "Redis 8 (BullMQ)",
        ok: false,
        latencyMs: Date.now() - t0,
        detail: err instanceof Error ? err.message.slice(0, 90) : "Falha de conexão",
      });
    }
  }

  // 3. Stalwart SMTP (465 SSL/TLS)
  {
    const t0 = Date.now();
    const host = (process.env.STALWART_HOST || "").trim();
    const port = Number(process.env.STALWART_SMTP_PORT || 465);
    const user = (process.env.STALWART_SMTP_USER || "").trim();
    const pass = (process.env.STALWART_SMTP_PASS || "").trim();
    try {
      if (!host || !user || !pass) throw new Error("STALWART_SMTP_* incompleto");
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
        tls: { rejectUnauthorized: false },
        connectionTimeout: 6000,
        greetingTimeout: 6000,
      });
      await transporter.verify();
      checks.push({
        id: "stalwart_smtp",
        name: `Stalwart SMTP (${port})`,
        ok: true,
        latencyMs: Date.now() - t0,
        detail: `Autenticado como ${user} em ${host}:${port}`,
      });
    } catch (err) {
      checks.push({
        id: "stalwart_smtp",
        name: `Stalwart SMTP (${port})`,
        ok: false,
        latencyMs: Date.now() - t0,
        detail: err instanceof Error ? err.message.slice(0, 100) : "Erro SMTP",
      });
    }
  }

  // 4. Stalwart Admin API
  {
    const t0 = Date.now();
    const apiUrl = (
      process.env.STALWART_API_URL || "https://stalwart.gestaocomercial360.com.br"
    ).replace(/\/+$/, "");
    const token = (process.env.STALWART_API_TOKEN || "").trim();
    const adminUser = (
      process.env.STALWART_ADMIN_USER || "admin@gestaocomercial360.com.br"
    ).trim();

    try {
      if (!token || token === "DEFINIR_TOKEN_API_DO_STALWART") {
        throw new Error("STALWART_API_TOKEN não configurado");
      }
      const encoded = Buffer.from(`${adminUser}:${token}`).toString("base64");
      const res = await fetch(`${apiUrl}/api/principal?type=domain`, {
        headers: { Authorization: `Basic ${encoded}` },
        signal: AbortSignal.timeout(6000),
      });
      checks.push({
        id: "stalwart_api",
        name: "Stalwart API (Auto-Provision)",
        ok: res.ok,
        latencyMs: Date.now() - t0,
        detail: res.ok
          ? `HTTP ${res.status} · Autenticado em ${apiUrl}`
          : `HTTP ${res.status} em ${apiUrl}`,
      });
    } catch (err) {
      checks.push({
        id: "stalwart_api",
        name: "Stalwart API (Auto-Provision)",
        ok: false,
        latencyMs: Date.now() - t0,
        detail: err instanceof Error ? err.message.slice(0, 90) : "Erro na API Stalwart",
      });
    }
  }

  // 5. Cloudflare API
  {
    const t0 = Date.now();
    const cfToken = (process.env.CLOUDFLARE_API_TOKEN || "").trim();
    try {
      if (!cfToken) throw new Error("CLOUDFLARE_API_TOKEN vazio");
      const res = await fetch("https://api.cloudflare.com/client/v4/user/tokens/verify", {
        headers: { Authorization: `Bearer ${cfToken}` },
        signal: AbortSignal.timeout(6000),
      });
      const data = await res.json();
      checks.push({
        id: "cloudflare",
        name: "Cloudflare DNS API",
        ok: Boolean(data.success),
        latencyMs: Date.now() - t0,
        detail: data.success
          ? `Token ativo (${data.result?.status || "active"})`
          : data.errors?.[0]?.message || "Token inválido",
      });
    } catch (err) {
      checks.push({
        id: "cloudflare",
        name: "Cloudflare DNS API",
        ok: false,
        latencyMs: Date.now() - t0,
        detail: err instanceof Error ? err.message.slice(0, 90) : "Erro Cloudflare",
      });
    }
  }

  return NextResponse.json({
    allOk: checks.every((c) => c.ok),
    checkedAt: new Date().toISOString(),
    checks,
  });
}
