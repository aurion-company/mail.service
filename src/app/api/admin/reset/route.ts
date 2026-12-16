import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { clearMemoryStore } from "@/lib/store";

export async function POST() {
  const session = await getServerSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Apenas SUPER_ADMIN pode zerar os dados." }, { status: 403 });
  }

  clearMemoryStore();

  let dbCleared = false;
  try {
    await prisma.$transaction([
      prisma.emailLog.deleteMany(),
      prisma.mailbox.deleteMany(),
      prisma.apiKey.deleteMany(),
      prisma.webhookEndpoint.deleteMany(),
      prisma.domain.deleteMany(),
    ]);
    dbCleared = true;
  } catch {
    dbCleared = false;
  }

  return NextResponse.json({
    cleared: true,
    dbCleared,
    message: dbCleared
      ? "Todos os dados do PostgreSQL e memória foram zerados com sucesso."
      : "Dados em memória zerados (PostgreSQL indisponível neste ambiente).",
  });
}
