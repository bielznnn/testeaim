// ============================================================================
// analyze-routine — Supabase Edge Function
//
// Recebe um resumo do progresso do jogador por categoria (calculado no
// front-end a partir dos dados reais do benchmark do KovaaK's) e usa a
// Gemini API (Google) pra gerar um diagnóstico e uma rotina de treino
// personalizada, com sugestões de foco/mapas/cenários.
//
// POOL DE CHAVES: suporta várias GEMINI_API_KEY ao mesmo tempo (rotação
// automática em caso de cota estourada/overload), com a MESMA lógica do
// server/services/gemini.js do sistema principal (Gyle). Veja
// ../_shared/gemini-pool.ts para os detalhes e as formas de configurar.
//
// SETUP:
//   supabase secrets set GEMINI_API_KEY_1=SUA_CHAVE_1 GEMINI_API_KEY_2=SUA_CHAVE_2 ...
//   supabase functions deploy analyze-routine
//
// Sem nenhuma secret configurada, o front-end (IARoutineGenerator) já cai
// automaticamente num modo local (sem IA) usando só os dados de progresso.
//
// LOGGING (admin_schema.sql / log_user_activity):
//   Loga direto aqui (Opção B do LOGGING_SNIPPET.md), assim não depende do
//   front-end chamar a RPC depois. Exige que o front passe o header
//   x-session-token nessa chamada (igual já faz em get-protected-content).
// ============================================================================

import { createClient } from "npm:@supabase/supabase-js@2";
import {
  hasApiKey,
  getApiKeyCount,
  pickNextAvailableState,
  cooldownKey,
  classifyHttpError,
  keyNumber,
  totalKeys,
  sleep,
} from "../_shared/gemini-pool.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-session-token",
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

// Loga a ação de forma best-effort: nunca deve derrubar a resposta pro
// usuário se o log falhar (RPC ausente, coluna diferente, etc.).
async function logActivity(sessionToken: string | null, detail: Record<string, unknown>) {
  if (!sessionToken) return;
  try {
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const { error } = await admin.rpc("log_user_activity", {
      p_session_token: sessionToken,
      p_action: "ai_analyze_routine",
      p_detail: detail,
    });
    if (error) console.error("log_user_activity falhou:", error);
  } catch (e) {
    console.error("log_user_activity falhou:", e);
  }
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

/**
 * Chama o Gemini com rotação de chaves. Mesma estratégia do chatCompletion()
 * em gemini.js: até 3 voltas completas no pool de chaves (maxRounds), com
 * cooldown por chave em erro de cota/overload, e um pequeno backoff a cada
 * volta completa pra não martelar o Google sem parar.
 */
async function callGemini(summary: CategorySummary[], playerName?: string, benchmarkLabel?: string) {
  if (!hasApiKey()) throw new Error("MISSING_GEMINI_API_KEY");

  const userContent = JSON.stringify({
    player: playerName || "jogador",
    benchmark: benchmarkLabel || "benchmark selecionado",
    categorySummary: summary,
  });

  const requestBody = JSON.stringify({
    system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: "user", parts: [{ text: userContent }] }],
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.6,
    },
  });

  const maxRounds = 3;
  const total = totalKeys();
  const maxAttempts = Math.max(total, 1) * maxRounds;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const state = pickNextAvailableState();

    let res: Response;
    try {
      res = await fetch(
        `${GEMINI_API_BASE}/models/${GEMINI_MODEL}:generateContent?key=${state.key}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: requestBody,
        }
      );
    } catch (networkErr) {
      // Erro de rede (não é resposta do Gemini) — trata como retryable,
      // tenta a próxima chave.
      lastError = networkErr;
      cooldownKey(state, false);
      continue;
    }

    if (res.ok) {
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error("GEMINI_EMPTY_RESPONSE");
      const cleaned = text.replace(/```json|```/g, "").trim();
      return JSON.parse(cleaned);
    }

    const errBody = await res.text().catch(() => "");
    console.error("Gemini generateContent error:", res.status, errBody);
    const { isOverload, isQuota, isRetryable } = classifyHttpError(res.status, errBody);
    lastError = new Error(`GEMINI_FETCH_FAILED_${res.status}${errBody ? ": " + errBody : ""}`);

    if (!isRetryable) {
      // Erro que não é de cota/overload (ex: prompt inválido) — não
      // adianta trocar de chave.
      throw lastError;
    }

    cooldownKey(state, isQuota);
    console.warn(
      `[gemini] Chave #${keyNumber(state)}/${total} falhou (${
        isOverload ? "modelo sobrecarregado (503/high demand)" : "rate limit/cota"
      }) — tentando a próxima.`
    );

    if ((attempt + 1) % total === 0) {
      const round = Math.floor((attempt + 1) / total);
      await sleep(Math.min(500 * round, 2000));
    }
  }

  throw lastError || new Error("Todas as chaves GEMINI_API_KEY disponíveis estão indisponíveis no momento.");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "METHOD_NOT_ALLOWED" }, 405);
  }

  if (!hasApiKey()) {
    return jsonResponse({ error: "MISSING_GEMINI_API_KEY" }, 500);
  }

  const sessionToken = req.headers.get("x-session-token");

  try {
    const body = await req.json().catch(() => ({}));
    const summary = Array.isArray(body?.summary) ? body.summary : [];
    if (summary.length === 0) {
      return jsonResponse({ error: "MISSING_SUMMARY" }, 400);
    }

    console.log(`[analyze-routine] Pool com ${getApiKeyCount()} chave(s) Gemini configurada(s).`);

    const result = await callGemini(summary, body?.playerName, body?.benchmarkLabel);

    // Log best-effort — não bloqueia nem falha a resposta.
    logActivity(sessionToken, {
      benchmarkLabel: body?.benchmarkLabel ?? null,
      categoryCount: summary.length,
    });

    return jsonResponse(result);
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "INTERNAL_ERROR";
    return jsonResponse({ error: message }, 500);
  }
});