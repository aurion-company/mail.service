import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { qualifyLeadBatch } from "@/lib/bounce-guard";
import { recordAuditLog } from "@/lib/audit";

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsvLeads(rawText: string): {
  headers: string[];
  emailColumn: string;
  uniqueRows: { email: string; row: Record<string, string> }[];
  totalImported: number;
  duplicatesCount: number;
} {
  const cleanText = rawText.replace(/^\uFEFF/, "").trim();
  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { headers: [], emailColumn: "email", uniqueRows: [], totalImported: 0, duplicatesCount: 0 };
  }

  // Detecta separador predominante: TAB (\t — padrão RD Station), ponto-e-vírgula (;) ou vírgula (,)
  const firstLine = lines[0];
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter =
    tabCount >= semiCount && tabCount >= commaCount && tabCount > 0
      ? "\t"
      : semiCount > commaCount
      ? ";"
      : ",";

  const firstCells = splitCsvLine(firstLine, delimiter);
  const firstLineHasEmail = firstCells.some((c) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c));

  let headers: string[];
  let dataLines: string[];

  if (firstLineHasEmail) {
    // Sem cabeçalho — cria colunas genéricas
    headers = firstCells.map((c, idx) =>
      c.includes("@") ? "email" : idx === 0 ? "nome" : `coluna_${idx + 1}`
    );
    // Garante nomes únicos
    const used = new Set<string>();
    headers = headers.map((h, i) => {
      const key = used.has(h) ? `${h}_${i + 1}` : h;
      used.add(key);
      return key;
    });
    dataLines = lines;
  } else {
    headers = firstCells.map((h, i) => h || `coluna_${i + 1}`);
    dataLines = lines.slice(1);
  }

  // Identifica coluna de e-mail
  let emailColIdx = headers.findIndex((h) => /e-?mail/i.test(h));
  if (emailColIdx === -1) {
    // Procura na primeira linha de dados
    for (const dl of dataLines.slice(0, 5)) {
      const cells = splitCsvLine(dl, delimiter);
      const found = cells.findIndex((c) => c.includes("@"));
      if (found !== -1) {
        emailColIdx = found;
        break;
      }
    }
  }
  if (emailColIdx === -1) emailColIdx = 0;

  const emailColumn = headers[emailColIdx] || "email";
  const seen = new Set<string>();
  const uniqueRows: { email: string; row: Record<string, string> }[] = [];
  let totalImported = 0;
  let duplicatesCount = 0;

  for (const dl of dataLines) {
    const cells = splitCsvLine(dl, delimiter);
    let rawEmail = (cells[emailColIdx] || "").trim();
    if (!rawEmail) continue;

    // Se a célula tiver texto extra ao redor do e-mail (ex: "Nome <a@b.com>" ou espaço), extrai o e-mail limpo
    if (rawEmail.includes(" ") || rawEmail.includes("<")) {
      const m = rawEmail.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      if (m) rawEmail = m[0];
    }

    totalImported += 1;
    const key = rawEmail.toLowerCase();
    if (seen.has(key)) {
      duplicatesCount += 1;
      continue;
    }
    seen.add(key);

    const rowObj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rowObj[h] = cells[idx] ?? "";
    });
    uniqueRows.push({ email: rawEmail, row: rowObj });
  }

  return { headers, emailColumn, uniqueRows, totalImported, duplicatesCount };
}

export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  try {
    // Se pediu um ID específico, retorna a análise completa para reabrir e baixar CSVs
    if (id) {
      const job = await prisma.leadHygieneJob.findUnique({ where: { id } });
      if (!job) {
        return NextResponse.json({ error: "Análise não encontrada." }, { status: 404 });
      }
      return NextResponse.json({
        job: {
          id: job.id,
          name: job.name,
          fileName: job.fileName,
          totalImported: job.totalImported,
          duplicatesCount: job.duplicatesCount,
          hotCount: job.hotCount,
          corporateCount: job.corporateCount,
          warmCount: job.warmCount,
          blockedCount: job.blockedCount,
          createdBy: job.createdBy,
          createdAt: job.createdAt.toISOString(),
        },
        headers: (job.headers as string[] | null) || ["email"],
        items: (job.results as unknown[] | null) || [],
        aiReport: job.aiReport || null,
      });
    }

    // Lista leve do histórico (sem carregar o JSON pesado de results)
    const jobs = await prisma.leadHygieneJob.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        name: true,
        fileName: true,
        totalImported: true,
        duplicatesCount: true,
        hotCount: true,
        corporateCount: true,
        warmCount: true,
        blockedCount: true,
        createdBy: true,
        createdAt: true,
      },
    });
    return NextResponse.json({
      jobs: jobs.map((j) => ({
        ...j,
        createdAt: j.createdAt.toISOString(),
      })),
    });
  } catch {
    return NextResponse.json({ jobs: [] });
  }
}

export async function DELETE(req: NextRequest) {
  const session = await getServerSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id") || "";
  if (!id) {
    return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  }

  await prisma.leadHygieneJob.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }

  const body = await req.json();
  const name = String(body.name || "Higienização de Lista").trim();
  const fileName = body.fileName ? String(body.fileName).trim() : null;
  const csvText = String(body.csvText || "");

  if (!csvText.trim()) {
    return NextResponse.json({ error: "Envie um arquivo CSV ou cole a lista de leads." }, { status: 400 });
  }

  const { headers, emailColumn, uniqueRows, totalImported, duplicatesCount } = parseCsvLeads(csvText);

  if (uniqueRows.length === 0) {
    return NextResponse.json({ error: "Nenhum registro encontrado no CSV enviado." }, { status: 400 });
  }

  // Suporta bases grandes do RD Station (até 50.000 leads únicos) com pré-resolução rápida de MX por domínio único
  const limitedRows = uniqueRows.slice(0, 50000);
  const items = await qualifyLeadBatch(limitedRows);

  const hotCount = items.filter((i) => i.tier === "HOT").length;
  const corporateCount = items.filter((i) => i.segment === "CORPORATE").length;
  const warmCount = items.filter((i) => i.tier === "WARM").length;
  const blockedCount = items.filter((i) => i.tier === "BLOCKED").length;

  let savedJob = {
    id: `hyg_${Date.now()}`,
    name,
    fileName,
    totalImported,
    duplicatesCount,
    hotCount,
    corporateCount,
    warmCount,
    blockedCount,
    createdBy: session.email,
    createdAt: new Date().toISOString(),
  };

  try {
    const dbJob = await prisma.leadHygieneJob.create({
      data: {
        name,
        fileName,
        totalImported,
        duplicatesCount,
        hotCount,
        corporateCount,
        warmCount,
        blockedCount,
        headers,
        results: items as unknown as object,
        createdBy: session.email,
      },
    });
    savedJob = {
      id: dbJob.id,
      name: dbJob.name,
      fileName: dbJob.fileName,
      totalImported: dbJob.totalImported,
      duplicatesCount: dbJob.duplicatesCount,
      hotCount: dbJob.hotCount,
      corporateCount: dbJob.corporateCount,
      warmCount: dbJob.warmCount,
      blockedCount: dbJob.blockedCount,
      createdBy: dbJob.createdBy,
      createdAt: dbJob.createdAt.toISOString(),
    };
  } catch {
    // segue com retorno em memória se tabela ainda não foi migrada
  }

  await recordAuditLog({
    actor: session.email,
    action: "LEAD_HYGIENE_RUN",
    entity: "system",
    target: `${name} (${hotCount} quentes / ${blockedCount} bloqueados)`,
    details: {
      fileName,
      totalImported,
      duplicatesCount,
      hotCount,
      corporateCount,
      warmCount,
      blockedCount,
    },
  });

  return NextResponse.json({
    job: savedJob,
    headers,
    emailColumn,
    items,
  });
}
