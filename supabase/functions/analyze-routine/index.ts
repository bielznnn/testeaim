// ============================================================================
// analyze-routine — Supabase Edge Function
//
// Recebe um resumo do progresso do jogador por categoria (calculado no
// front-end a partir dos dados reais do benchmark do KovaaK's) e usa a
// Gemini API (Google) pra gerar um diagnóstico e uma rotina de treino
// personalizada, com sugestões de foco/mapas/cenários.
//
// Essa função usa o mesmo provedor (Gemini) que a "analyze-video-clip", só
// que sem vídeo — manda só o resumo numérico em texto. Trocamos de Anthropic
// pra Gemini aqui pra manter as duas funções de IA do projeto no mesmo
// provedor/chave.
//
// SETUP:
//   1. Use a mesma chave já configurada pra "analyze-video-clip"
//      (ou crie uma nova em https://aistudio.google.com/apikey):
//      supabase secrets set GEMINI_API_KEY=SUA_CHAVE
//   2. supabase functions deploy analyze-routine
//
// Sem essa secret configurada, o front-end (IARoutineGenerator) já cai
// automaticamente num modo local (sem IA) usando só os dados de progresso.
// ============================================================================

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GEMINI_MODEL = "gemini-flash-latest";
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

type CategorySummary = {
  category: string;
  progressPct: number;
  scenarioCount: number;
};

const SYSTEM_PROMPT = `Você é um treinador de aim training especializado em KovaaK's. Você recebe um
resumo do progresso de um jogador em categorias de um benchmark real (0-100%, quanto menor,
mais fraco o jogador está naquela categoria) e deve:

1. Escrever um diagnóstico curto (3-5 frases, em português do Brasil) apontando os padrões
   prováveis de erro por trás das categorias mais fracas (ex: baixo progresso em categorias de
   "Static"/precisão geralmente indica problema de controle fino/parada da mira; baixo progresso
   em "Speed"/"Dynamic" indica falta de velocidade de reação ou flicks imprecisos; baixo progresso
   em "Tracking" indica dificuldade de acompanhar alvos em movimento contínuo).
2. Montar uma rotina de treino de 3 a 5 dias, cada dia focado em 1-2 categorias fracas, com nome
   do dia, foco, duração sugerida (ex: "30-40 min"), 2-4 sugestões de tipos de cenário genéricos
   (nomes de estilo comum no KovaaK's, ex: "Voxel Track", "Pasu Track", "1wall6targets", "Popcorn"),
   e uma nota curta de como treinar corretamente aquele foco.
3. Escrever uma dica final curta.

Responda ESTRITAMENTE em JSON válido, sem markdown, sem texto fora do JSON, no formato:
{
  "diagnosis": "string",
  "routine": [
    { "day": "Dia 1", "title": "string curto", "focus": "nome da categoria", "duration": "string", "scenarios": ["string", "string"], "notes": "string" }
  ],
  "tips": "string"
}`;

async function callGemini(summary: CategorySummary[], playerName?: string, benchmarkLabel?: string) {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) throw new Error("MISSING_GEMINI_API_KEY");

  const userContent = JSON.stringify({
    player: playerName || "jogador",
    benchmark: benchmarkLabel || "benchmark selecionado",
    categorySummary: summary,
  });

  const res = await fetch(
    `${GEMINI_API_BASE}/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: "user", parts: [{ text: userContent }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.6,
        },
      }),
    }
  );

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    console.error("Gemini generateContent error:", res.status, errBody);
    throw new Error("GEMINI_FETCH_FAILED_" + res.status);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("GEMINI_EMPTY_RESPONSE");

  const cleaned = text.replace(/```json|```/g, "").trim();
  return JSON.parse(cleaned);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "METHOD_NOT_ALLOWED" }, 405);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const summary = Array.isArray(body?.summary) ? body.summary : [];
    if (summary.length === 0) {
      return jsonResponse({ error: "MISSING_SUMMARY" }, 400);
    }

    const result = await callGemini(summary, body?.playerName, body?.benchmarkLabel);
    return jsonResponse(result);
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "INTERNAL_ERROR";
    return jsonResponse({ error: message }, 500);
  }
});