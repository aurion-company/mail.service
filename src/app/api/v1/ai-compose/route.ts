import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { generateWithSmartAi } from "@/lib/ai-router";

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const body = await req.json();
  const instruction = String(body.instruction || "").trim();
  const currentBody = String(body.currentBody || "").trim();
  const subject = String(body.subject || "").trim();

  if (!instruction && !currentBody) {
    return NextResponse.json({ error: "Informe o que deseja escrever ou melhorar." }, { status: 400 });
  }

  const systemPrompt = `Você é um assistente de redação de e-mails executivos em Português do Brasil.
Responda APENAS com JSON válido:
{
  "subject": "assunto sugerido curto e claro",
  "html": "<p>corpo do e-mail em HTML limpo, natural, sem exageros</p>"
}`;

  const userPrompt = `Instrução do usuário: ${instruction || "Melhore e deixe mais profissional o texto abaixo"}
Assunto atual: ${subject || "(vazio)"}
Texto atual: ${currentBody || "(vazio)"}`;

  const ai = await generateWithSmartAi({
    systemPrompt,
    userPrompt,
    jsonMode: true,
    preferHighQuota: true, // usa Groq 8B primeiro para respostas instantâneas e economia máxima de cota
  });

  if (ai.text) {
    try {
      const parsed = JSON.parse(ai.text);
      return NextResponse.json({
        subject: parsed.subject || subject,
        html: parsed.html || currentBody,
        provider: ai.provider,
        model: ai.model,
      });
    } catch {
      return NextResponse.json({
        subject,
        html: `<p>${ai.text.replace(/\n/g, "<br/>")}</p>`,
        provider: ai.provider,
        model: ai.model,
      });
    }
  }

  return NextResponse.json(
    { error: "Provedores de IA temporariamente indisponíveis." },
    { status: 503 }
  );
}
