import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { generateWithSmartAi } from "@/lib/ai-router";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }

  const body = await req.json();
  const {
    jobId,
    listName,
    totalImported,
    duplicatesCount,
    hotCount,
    corporateCount,
    warmCount,
    blockedCount,
    topDomains,
    sampleLeads,
  } = body;

  const systemPrompt = `Você é um especialista sênior em Email Marketing, Entregabilidade e Conversão de Leads (RD Station / CRM).
Responda SEMPRE em JSON válido em Português do Brasil com as chaves exatas:
{
  "resumoExecutivo": "2 a 3 frases diretas analisando a saúde dessa base e potencial de conversão",
  "cadenciaRecomendada": "velocidade ideal em e-mails/min e estratégia de aquecimento para esse volume",
  "estrategiaAbordagem": ["passo 1 prático", "passo 2 prático", "passo 3 prático"],
  "assuntoSugerido": "assunto de alta abertura usando {{nome}}",
  "copyHtmlSugerida": "<div style='font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;'>...HTML limpo e persuasivo usando {{nome}}...</div>"
}`;

  const userPrompt = `Analise esta higienização de base de leads:
- Nome da lista: ${listName || "Base de Leads"}
- Total importado: ${totalImported || 0}
- Duplicados removidos: ${duplicatesCount || 0}
- Leads Quentes (válidos com MX ativo): ${hotCount || 0} (sendo ${corporateCount || 0} corporativos)
- Leads Mornos / Genéricos: ${warmCount || 0}
- Inválidos / Bloqueados (sem MX, typo ou bounce): ${blockedCount || 0}
- Principais domínios: ${(Array.isArray(topDomains) ? topDomains : []).slice(0, 10).join(", ")}
- Amostra de leads: ${JSON.stringify((Array.isArray(sampleLeads) ? sampleLeads : []).slice(0, 10))}`;

  const ai = await generateWithSmartAi({
    systemPrompt,
    userPrompt,
    jsonMode: true,
  });

  if (ai.text) {
    try {
      const parsed = JSON.parse(ai.text);
      if (jobId) {
        prisma.leadHygieneJob
          .update({ where: { id: String(jobId) }, data: { aiReport: parsed } })
          .catch(() => {});
      }
      return NextResponse.json({
        report: parsed,
        aiMeta: {
          provider: ai.provider,
          model: ai.model,
          latencyMs: ai.latencyMs,
        },
      });
    } catch {
      // cai para fallback abaixo se JSON vier malformado
    }
  }

  return NextResponse.json({
    report: {
      resumoExecutivo: `Base "${listName || "Leads"}" higienizada com ${hotCount || 0} Leads Quentes (${corporateCount || 0} corporativos) prontos para disparo seguro e ${blockedCount || 0} endereços inválidos bloqueados antes de afetar sua reputação.`,
      cadenciaRecomendada:
        (hotCount || 0) > 2000
          ? "Comece com 30 e-mails/min nos primeiros lotes e suba para 60/min conforme a taxa de entrega se mantiver acima de 98%."
          : "30 e-mails/min pelo Stalwart VPS 1 com List-Unsubscribe ativo.",
      estrategiaAbordagem: [
        "Priorize primeiro os Leads Quentes Corporativos com uma abordagem consultiva e personalizada.",
        "Envie a campanha em lotes cadenciados para manter a nota 9.5/10 do servidor.",
        "Mantenha os leads bloqueados fora de futuros envios para proteger a entregabilidade.",
      ],
      assuntoSugerido: "{{nome}}, temos uma novidade especial para você",
      copyHtmlSugerida: `<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;"><h2 style="color:#0f172a;margin:0 0 12px;">Olá, {{nome}}!</h2><p style="color:#334155;line-height:1.6;">Preparamos uma condição exclusiva para quem faz parte da nossa base.</p><p style="color:#334155;line-height:1.6;">Responda este e-mail caso queira saber mais detalhes.</p></div>`,
    },
    aiMeta: {
      provider: "local-fallback",
      model: "deterministic",
      latencyMs: ai.latencyMs,
    },
  });
}
