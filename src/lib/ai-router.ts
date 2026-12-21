export interface AiCompletionResult {
  text: string;
  provider: "groq-primary" | "groq-fast" | "groq-qwen" | "gemini" | "local-fallback";
  model: string;
  latencyMs: number;
}

interface ProviderHealth {
  cooldownUntil: number;
  lastError?: string;
}

const providerHealth = new Map<string, ProviderHealth>();
const COOLDOWN_MS = 5 * 60_000; // 5 min de cooldown se bater rate limit (429) ou cair

function isAvailable(key: string): boolean {
  const h = providerHealth.get(key);
  if (!h) return true;
  return Date.now() > h.cooldownUntil;
}

function markUnhealthy(key: string, err: string) {
  providerHealth.set(key, {
    cooldownUntil: Date.now() + COOLDOWN_MS,
    lastError: err.slice(0, 180),
  });
}

async function callGroq(
  model: string,
  systemPrompt: string,
  userPrompt: string,
  jsonMode: boolean
): Promise<string> {
  const apiKey = (process.env.GROQ_API_KEY || "").trim();
  if (!apiKey) throw new Error("GROQ_API_KEY não configurada");

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      max_tokens: 1200,
      ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Groq ${model} HTTP ${res.status}: ${errText.slice(0, 160)}`);
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error(`Groq ${model} retornou resposta vazia`);
  return String(content);
}

async function callGemini(
  systemPrompt: string,
  userPrompt: string,
  jsonMode: boolean
): Promise<string> {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY não configurada");

  const model = "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 1200,
        ...(jsonMode ? { responseMimeType: "application/json" } : {}),
      },
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 160)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Gemini retornou resposta vazia");
  return String(text);
}

/**
 * Roteador inteligente de IA (verifica saúde e faz failover automático):
 * 1) Groq openai/gpt-oss-120b (alta qualidade) ou openai/gpt-oss-20b (altíssima cota)
 * 2) Groq qwen/qwen3.8-27b (ótimo em Português + cota independente)
 * 3) Gemini 2.5 Flash (provedor alternativo se o Groq cair)
 */
export async function generateWithSmartAi(params: {
  systemPrompt: string;
  userPrompt: string;
  jsonMode?: boolean;
  preferHighQuota?: boolean;
}): Promise<AiCompletionResult> {
  const jsonMode = Boolean(params.jsonMode);
  const start = Date.now();

  const candidates: Array<{
    id: "groq-primary" | "groq-fast" | "groq-qwen" | "gemini";
    model: string;
    run: () => Promise<string>;
  }> = params.preferHighQuota
    ? [
        {
          id: "groq-fast",
          model: "openai/gpt-oss-20b",
          run: () => callGroq("openai/gpt-oss-20b", params.systemPrompt, params.userPrompt, jsonMode),
        },
        {
          id: "groq-qwen",
          model: "qwen/qwen3.8-27b",
          run: () => callGroq("qwen/qwen3.8-27b", params.systemPrompt, params.userPrompt, jsonMode),
        },
        {
          id: "groq-primary",
          model: "openai/gpt-oss-120b",
          run: () => callGroq("openai/gpt-oss-120b", params.systemPrompt, params.userPrompt, jsonMode),
        },
        {
          id: "gemini",
          model: "gemini-2.5-flash",
          run: () => callGemini(params.systemPrompt, params.userPrompt, jsonMode),
        },
      ]
    : [
        {
          id: "groq-primary",
          model: "openai/gpt-oss-120b",
          run: () => callGroq("openai/gpt-oss-120b", params.systemPrompt, params.userPrompt, jsonMode),
        },
        {
          id: "groq-fast",
          model: "openai/gpt-oss-20b",
          run: () => callGroq("openai/gpt-oss-20b", params.systemPrompt, params.userPrompt, jsonMode),
        },
        {
          id: "groq-qwen",
          model: "qwen/qwen3.8-27b",
          run: () => callGroq("qwen/qwen3.8-27b", params.systemPrompt, params.userPrompt, jsonMode),
        },
        {
          id: "gemini",
          model: "gemini-2.5-flash",
          run: () => callGemini(params.systemPrompt, params.userPrompt, jsonMode),
        },
      ];

  // Primeiro tenta apenas os que estão saudáveis (fora de cooldown); se todos estiverem em cooldown, tenta todos
  const ordered = [
    ...candidates.filter((c) => isAvailable(c.id)),
    ...candidates.filter((c) => !isAvailable(c.id)),
  ];

  for (const cand of ordered) {
    try {
      const text = await cand.run();
      providerHealth.delete(cand.id);
      return {
        text,
        provider: cand.id,
        model: cand.model,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      markUnhealthy(cand.id, err instanceof Error ? err.message : "erro desconhecido");
    }
  }

  return {
    text: "",
    provider: "local-fallback",
    model: "deterministic",
    latencyMs: Date.now() - start,
  };
}
