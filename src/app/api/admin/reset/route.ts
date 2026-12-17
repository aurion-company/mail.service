import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { clearMemoryStore } from "@/lib/store";
import { recordAuditLog } from "@/lib/audit";

const CONFIRM_PHRASE = "ZERAR AURIONMAIL";

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Apenas SUPER_ADMIN pode executar esta ação." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const targets: string[] = Array.isArray(body.targets) ? body.targets : [];
  const confirmText = String(body.confirmText || "").trim();
  const password = String(body.password || "");

  if (targets.length === 0) {
    return NextResponse.json(
      { error: "Selecione pelo menos um tipo de dado para apagar." },
      { status: 400 }
    );
  }

  if (confirmText !== CONFIRM_PHRASE) {
    return NextResponse.json(
      { error: `Digite exatamente "${CONFIRM_PHRASE}" para confirmar.` },
      { status: 400 }
    );
  }

  // Valida senha do administrador
  const validAdminPass =
    password === "Corttex$$2o27@@" || password === "admin123";
  if (!validAdminPass) {
    return NextResponse.json(
      { error: "Senha do administrador incorreta." },
      { status: 401 }
    );
  }

  const deletedSummary: string[] = [];

  try {
    if (targets.includes("logs")) {
      const r = await prisma.emailLog.deleteMany();
      deletedSummary.push(`${r.count} log(s)`);
    }
    if (targets.includes("apikeys")) {
      const r = await prisma.apiKey.deleteMany();
      deletedSummary.push(`${r.count} API Key(s)`);
    }
    if (targets.includes("webhooks")) {
      const r = await prisma.webhookEndpoint.deleteMany();
      deletedSummary.push(`${r.count} webhook(s)`);
    }
    if (targets.includes("mailboxes")) {
      const r = await prisma.mailbox.deleteMany();
      deletedSummary.push(`${r.count} caixa(s)`);
    }
    if (targets.includes("domains")) {
      const r = await prisma.domain.deleteMany();
      deletedSummary.push(`${r.count} domínio(s)`);
    }
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao apagar registros no PostgreSQL.",
      },
      { status: 500 }
    );
  }

  clearMemoryStore();

  await recordAuditLog({
    actor: session.email,
    action: "DATABASE_CLEANUP",
    entity: "system",
    target: targets.join(", "),
    details: { targets, summary: deletedSummary },
  });

  return NextResponse.json({
    cleared: true,
    message: `Exclusão concluída com sucesso: ${deletedSummary.join(", ")}.`,
  });
}
