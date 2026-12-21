import dns from "dns/promises";
import { prisma } from "@/lib/prisma";

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "yopmail.com",
  "10minutemail.com",
  "guerrillamail.com",
  "guerrillamail.net",
  "tempmail.com",
  "temp-mail.org",
  "sharklasers.com",
  "trashmail.com",
  "dispostable.com",
  "throwawaymail.com",
  "getnada.com",
  "mohmal.com",
  "fakeinbox.com",
  "maildrop.cc",
  "mintemail.com",
  "mytemp.email",
  "emailondeck.com",
  "burnermail.io",
  "tmpmail.org",
]);

const COMMON_TYPOS: Record<string, string> = {
  "gmial.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.com.br": "gmail.com",
  "hotmial.com": "hotmail.com",
  "hotmal.com": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "outlok.com": "outlook.com",
  "outllok.com": "outlook.com",
  "outlook.con": "outlook.com",
  "yaho.com": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "iclud.com": "icloud.com",
  "icoud.com": "icloud.com",
};

// Cache de MX em memória (5 min) para validar milhares de e-mails sem sobrecarregar DNS
const mxCache = new Map<string, { valid: boolean; expiresAt: number }>();

async function hasValidMx(domain: string): Promise<boolean> {
  const now = Date.now();
  const cached = mxCache.get(domain);
  if (cached && cached.expiresAt > now) {
    return cached.valid;
  }

  let valid = false;
  try {
    const records = await dns.resolveMx(domain);
    valid = Array.isArray(records) && records.length > 0 && records.some((r) => Boolean(r.exchange));
  } catch {
    // Fallback: alguns domínios antigos aceitam mail via registro A
    try {
      const aRecords = await dns.resolve4(domain);
      valid = Array.isArray(aRecords) && aRecords.length > 0;
    } catch {
      valid = false;
    }
  }

  mxCache.set(domain, { valid, expiresAt: now + 5 * 60_000 });
  return valid;
}

export interface EmailValidationResult {
  email: string;
  valid: boolean;
  code: "OK" | "SYNTAX" | "TYPO" | "DISPOSABLE" | "INVALID_MX" | "SUPPRESSED";
  reason?: string;
  suggestion?: string;
}

export async function validateRecipientEmail(
  rawEmail: string,
  options?: { checkMx?: boolean; checkSuppression?: boolean }
): Promise<EmailValidationResult> {
  const email = String(rawEmail || "").trim().toLowerCase();
  const checkMx = options?.checkMx !== false;
  const checkSuppression = options?.checkSuppression !== false;

  // Camada 1: Sintaxe
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { email, valid: false, code: "SYNTAX", reason: "Formato de e-mail inválido" };
  }

  const [local, domain] = email.split("@");
  if (!local || !domain || local.length > 64 || domain.length > 253) {
    return { email, valid: false, code: "SYNTAX", reason: "Endereço malformado" };
  }

  // Camada 1b: Erros de digitação comuns
  if (COMMON_TYPOS[domain]) {
    const suggestion = `${local}@${COMMON_TYPOS[domain]}`;
    return {
      email,
      valid: false,
      code: "TYPO",
      reason: `Possível erro de digitação no domínio (você quis dizer ${suggestion}?)`,
      suggestion,
    };
  }

  // Camada 2: Domínios temporários / descartáveis
  if (DISPOSABLE_DOMAINS.has(domain)) {
    return {
      email,
      valid: false,
      code: "DISPOSABLE",
      reason: `Domínio descartável/temporário bloqueado (${domain})`,
    };
  }

  // Camada 4 (antes de DNS): Lista de Supressão no PostgreSQL
  if (checkSuppression) {
    try {
      const suppressed = await prisma.suppression.findUnique({ where: { email } });
      if (suppressed) {
        return {
          email,
          valid: false,
          code: "SUPPRESSED",
          reason: `Bloqueado na Lista de Supressão (${suppressed.reason})`,
        };
      }
    } catch {
      // ignora se tabela ainda não existir
    }
  }

  // Camada 3: Verificação real de DNS MX
  if (checkMx) {
    const mxOk = await hasValidMx(domain);
    if (!mxOk) {
      return {
        email,
        valid: false,
        code: "INVALID_MX",
        reason: `Domínio "${domain}" não possui servidor de e-mail (MX inexistente)`,
      };
    }
  }

  return { email, valid: true, code: "OK" };
}

export async function validateRecipientBatch(
  recipients: { email: string; name: string | null }[]
): Promise<{
  valid: { email: string; name: string | null }[];
  blocked: { email: string; code: string; reason: string }[];
}> {
  const valid: { email: string; name: string | null }[] = [];
  const blocked: { email: string; code: string; reason: string }[] = [];

  // Carrega toda a lista de supressão de uma vez (1 query só)
  let suppressedSet = new Set<string>();
  try {
    const rows = await prisma.suppression.findMany({ select: { email: true } });
    suppressedSet = new Set(rows.map((r) => r.email.toLowerCase()));
  } catch {
    // fallback vazio
  }

  // Valida em paralelo por lotes de 25 para ser super rápido mesmo com 5.000+ e-mails
  const CHUNK = 25;
  for (let i = 0; i < recipients.length; i += CHUNK) {
    const slice = recipients.slice(i, i + CHUNK);
    const results = await Promise.all(
      slice.map(async (r) => {
        const clean = r.email.trim().toLowerCase();
        if (suppressedSet.has(clean)) {
          return {
            rec: r,
            res: {
              email: clean,
              valid: false,
              code: "SUPPRESSED" as const,
              reason: "Bloqueado na Lista de Supressão (Hard Bounce anterior)",
            },
          };
        }
        const res = await validateRecipientEmail(clean, {
          checkMx: true,
          checkSuppression: false,
        });
        return { rec: r, res };
      })
    );

    for (const { rec, res } of results) {
      if (res.valid) {
        valid.push(rec);
      } else {
        blocked.push({
          email: rec.email,
          code: res.code,
          reason: res.reason || "Inválido",
        });
      }
    }
  }

  return { valid, blocked };
}

const HARD_BOUNCE_REGEX =
  /\b(550|551|553|554)\b|5\.1\.1|5\.1\.2|user unknown|mailbox not found|no such user|does not exist|invalid recipient|recipient address rejected|unknown user|account has been disabled/i;

export function isPermanentHardBounce(errorMsg?: string | null): boolean {
  if (!errorMsg) return false;
  return HARD_BOUNCE_REGEX.test(errorMsg);
}

export async function recordHardBounceIfPermanent(
  rawEmail: string,
  errorMsg?: string | null,
  source = "smtp"
): Promise<boolean> {
  if (!isPermanentHardBounce(errorMsg)) return false;
  const email = String(rawEmail || "").trim().toLowerCase();
  if (!email.includes("@")) return false;

  try {
    await prisma.suppression.upsert({
      where: { email },
      update: {
        reason: "HARD_BOUNCE",
        source,
        errorMsg: (errorMsg || "").slice(0, 240),
      },
      create: {
        email,
        reason: "HARD_BOUNCE",
        source,
        errorMsg: (errorMsg || "").slice(0, 240),
      },
    });
    return true;
  } catch {
    return false;
  }
}

const FREE_PROVIDERS = new Set([
  "gmail.com",
  "googlemail.com",
  "hotmail.com",
  "hotmail.com.br",
  "outlook.com",
  "outlook.com.br",
  "live.com",
  "msn.com",
  "yahoo.com",
  "yahoo.com.br",
  "icloud.com",
  "me.com",
  "mac.com",
  "uol.com.br",
  "bol.com.br",
  "terra.com.br",
  "ig.com.br",
  "globo.com",
  "globomail.com",
  "proton.me",
  "protonmail.com",
  "aol.com",
]);

const GENERIC_ROLE_PREFIXES = new Set([
  "noreply",
  "no-reply",
  "nao-responda",
  "naoresponda",
  "admin",
  "administrador",
  "info",
  "informacoes",
  "contato",
  "suporte",
  "support",
  "sac",
  "financeiro",
  "faturamento",
  "cobranca",
  "vendas",
  "comercial",
  "rh",
  "marketing",
  "atendimento",
  "postmaster",
  "webmaster",
  "billing",
  "hello",
  "oi",
  "ola",
  "geral",
  "secretaria",
  "recepcao",
  "compras",
]);

export interface QualifiedLeadItem {
  email: string;
  tier: "HOT" | "WARM" | "BLOCKED";
  segment: "CORPORATE" | "PERSONAL" | "GENERIC" | "INVALID";
  score: number;
  code: EmailValidationResult["code"];
  reason: string;
  suggestion?: string;
  row: Record<string, string>;
}

export async function qualifyLeadBatch(
  rows: { email: string; row: Record<string, string> }[]
): Promise<QualifiedLeadItem[]> {
  let suppressedSet = new Set<string>();
  try {
    const dbSup = await prisma.suppression.findMany({ select: { email: true } });
    suppressedSet = new Set(dbSup.map((s) => s.email.toLowerCase()));
  } catch {
    // fallback vazio
  }

  // 1. Pré-coleta todos os domínios únicos válidos sintaticamente para checar DNS MX uma única vez por domínio!
  const uniqueDomains = new Set<string>();
  for (const { email } of rows) {
    const clean = email.trim().toLowerCase();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) {
      const domain = clean.split("@")[1];
      if (domain && !COMMON_TYPOS[domain] && !DISPOSABLE_DOMAINS.has(domain)) {
        uniqueDomains.add(domain);
      }
    }
  }

  // Resolve DNS MX em paralelo por lotes de 40 domínios únicos (23.000+ leads em ~2 segundos!)
  const domainList = Array.from(uniqueDomains);
  const mxMap = new Map<string, boolean>();
  const DOMAIN_CHUNK = 40;
  for (let i = 0; i < domainList.length; i += DOMAIN_CHUNK) {
    const slice = domainList.slice(i, i + DOMAIN_CHUNK);
    const resolved = await Promise.all(
      slice.map(async (dom) => ({ dom, ok: await hasValidMx(dom) }))
    );
    for (const r of resolved) {
      mxMap.set(r.dom, r.ok);
    }
  }

  // 2. Classifica todos os leads instantaneamente em memória
  const output: QualifiedLeadItem[] = [];
  for (const { email, row } of rows) {
    const clean = email.trim().toLowerCase();

    if (suppressedSet.has(clean)) {
      output.push({
        email: clean,
        tier: "BLOCKED",
        segment: "INVALID",
        score: 0,
        code: "SUPPRESSED",
        reason: "Bloqueado na Lista de Supressão (Hard Bounce anterior)",
        row,
      });
      continue;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) {
      output.push({
        email: clean,
        tier: "BLOCKED",
        segment: "INVALID",
        score: 0,
        code: "SYNTAX",
        reason: "Formato de e-mail inválido",
        row,
      });
      continue;
    }

    const [localPart, domain] = clean.split("@");
    if (!localPart || !domain || localPart.length > 64 || domain.length > 253) {
      output.push({
        email: clean,
        tier: "BLOCKED",
        segment: "INVALID",
        score: 0,
        code: "SYNTAX",
        reason: "Endereço malformado",
        row,
      });
      continue;
    }

    if (COMMON_TYPOS[domain]) {
      const suggestion = `${localPart}@${COMMON_TYPOS[domain]}`;
      output.push({
        email: clean,
        tier: "BLOCKED",
        segment: "INVALID",
        score: 0,
        code: "TYPO",
        reason: `Possível erro de digitação no domínio (você quis dizer ${suggestion}?)`,
        suggestion,
        row,
      });
      continue;
    }

    if (DISPOSABLE_DOMAINS.has(domain)) {
      output.push({
        email: clean,
        tier: "BLOCKED",
        segment: "INVALID",
        score: 0,
        code: "DISPOSABLE",
        reason: `Domínio descartável/temporário bloqueado (${domain})`,
        row,
      });
      continue;
    }

    const mxOk = mxMap.get(domain) ?? false;
    if (!mxOk) {
      output.push({
        email: clean,
        tier: "BLOCKED",
        segment: "INVALID",
        score: 0,
        code: "INVALID_MX",
        reason: `Domínio "${domain}" não possui servidor de e-mail (MX inexistente)`,
        row,
      });
      continue;
    }

    const isGeneric = GENERIC_ROLE_PREFIXES.has(localPart);
    const isFree = FREE_PROVIDERS.has(domain);

    if (isGeneric) {
      output.push({
        email: clean,
        tier: "WARM",
        segment: "GENERIC",
        score: 60,
        code: "OK",
        reason: "MX válido, mas caixa genérica/departamental",
        row,
      });
    } else if (!isFree) {
      output.push({
        email: clean,
        tier: "HOT",
        segment: "CORPORATE",
        score: 96,
        code: "OK",
        reason: "Lead Quente — Domínio corporativo com MX ativo",
        row,
      });
    } else {
      output.push({
        email: clean,
        tier: "HOT",
        segment: "PERSONAL",
        score: 85,
        code: "OK",
        reason: "Lead Quente — E-mail pessoal válido com MX ativo",
        row,
      });
    }
  }

  return output;
}
