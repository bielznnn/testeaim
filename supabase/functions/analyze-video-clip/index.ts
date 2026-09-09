// ============================================================================
// analyze-video-clip — Supabase Edge Function
//
// Recebe um vídeo (multipart/form-data, campo "video") + um texto opcional
// de contexto (campo "context": ex. "sinto que erro flicks rápidos") e usa a
// Gemini API (Google) pra analisar o vídeo de verdade — frame a frame — e
// devolver um diagnóstico dos erros de mira + uma rotina de treino.
//
// Por que Gemini e não Anthropic aqui: hoje a Claude API não aceita vídeo
// como entrada (só texto, imagem e PDF). A Gemini API tem suporte nativo a
// vídeo e mantém um tier gratuito nos modelos "Flash".
//
// POOL DE CHAVES: suporta várias GEMINI_API_KEY, com a MESMA lógica de
// rotação/cooldown do server/services/gemini.js do sistema principal (Gyle).
// Veja ../_shared/gemini-pool.ts.
//
// IMPORTANTE (diferença em relação à analyze-routine): um arquivo enviado
// pela Files API do Gemini fica atrelado ao PROJETO da chave que fez o
// upload. Não dá pra fazer upload com a chave #1 e gerar o texto com a
// chave #2 — o file_uri não vai ser reconhecido. Por isso, aqui a rotação
// acontece em nível de "tentativa completa" (upload + análise): se uma
// chave estoura cota (no upload OU na geração), trocamos de chave e
// REENVIAMOS o vídeo do zero com a próxima chave disponível — só erros
// realmente transitórios (arquivo ainda processando, 503 passageiro)
// continuam sendo re-tentados na MESMA chave, como já era antes.
//
// SETUP:
//   supabase secrets set GEMINI_API_KEY_1=SUA_CHAVE_1 GEMINI_API_KEY_2=SUA_CHAVE_2 ...
//   supabase functions deploy analyze-video-clip
//
// LIMITES IMPORTANTES (configure no front-end também):
//   - Mantenha os vídeos curtos (recomendado: 15–60s) e comprimidos.
//     Edge Functions têm limite de tempo de execução, e vídeo grande = mais
//     tempo de upload pro Gemini + mais tempo de processamento no lado deles.
//   - MAX_VIDEO_BYTES abaixo é uma trava de segurança (ajuste se precisar,
//     mas cuidado com o timeout da function).
//   - O modelo usado é o alias "gemini-flash-latest", que a Google sempre
//     aponta pro Flash mais recente. Se quiser travar numa versão específica
//     (mais previsível, mas você precisa atualizar manualmente quando a
//     Google depreciar), troque pelo nome exato do modelo — confira a lista
//     atual em https://ai.google.dev/gemini-api/docs/models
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
  type KeyState,
} from "../_shared/gemini-pool.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-session-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GEMINI_MODEL = "gemini-flash-latest";
const GEMINI_UPLOAD_BASE = "https://generativelanguage.googleapis.com/upload/v1beta/files";
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

// ~45MB de folga. Ajuste conforme o limite de payload/timeout do seu projeto
// Supabase (confira a documentação atual do seu plano).
const MAX_VIDEO_BYTES = 45 * 1024 * 1024;

// Orçamento total de wall-clock pro fluxo INTEIRO (upload + análise,
// somando todas as chaves tentadas). Supabase costuma cortar em ~150s.
const TOTAL_TIME_BUDGET_MS = 130_000;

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
      p_action: "ai_analyze_video",
      p_detail: detail,
    });
    if (error) console.error("log_user_activity falhou:", error);
  } catch (e) {
    console.error("log_user_activity falhou:", e);
  }
}

const SYSTEM_PROMPT = `Você é um treinador de aim training especializado em jogos FPS (Valorant, CS2,
Apex, etc.) e em KovaaK's / Aim Lab. Você recebe um vídeo curto de uma sessão de treino de mira ou
de gameplay, gravado pelo próprio jogador, e deve assistir com atenção aos movimentos do crosshair
em relação aos alvos.

Analise:
- Overshoot/undershoot (o crosshair passa do alvo ou não chega a tempo).
- Microajustes tremidos ou excesso de correção (mira "vibrando" perto do alvo).
- Tempo de reação em flicks e engajamentos.
- Estabilidade de tracking em alvos que se movem continuamente.
- Recoil control, se for gameplay de tiro real (não só benchmark).
- Padrões de erro que se repetem mais de uma vez no vídeo.

Se o jogador escreveu um contexto (ex: "sinto que erro flicks"), leve em conta, mas analise o
vídeo de forma independente — não assuma que o problema relatado é o único ou o principal.

Responda ESTRITAMENTE em JSON válido, sem markdown, sem texto fora do JSON, no formato:
{
  "diagnosis": "string (4-6 frases em português do Brasil, resumindo os padrões de erro observados)",
  "mistakes": [
    { "moment": "string curto (ex: '0:03-0:05' ou 'nos flicks rápidos')", "issue": "string curta descrevendo o erro", "howToFix": "string curta com a correção" }
  ],
  "routine": [
    { "day": "Dia 1", "title": "string curto", "focus": "nome do problema/categoria", "duration": "string (ex: '30-40 min')", "scenarios": ["string", "string"], "notes": "string" }
  ],
  "tips": "string curta com uma dica final"
}
Gere de 3 a 5 dias na rotina, e de 2 a 6 itens em "mistakes" (apenas os padrões que você realmente
observou no vídeo — não invente erros genéricos se o vídeo não mostrar evidência clara).`;

async function uploadVideoToGemini(apiKey: string, bytes: Uint8Array, mimeType: string) {
  // Passo 1: inicia o upload resumível e recebe a URL de upload.
  const startRes = await fetch(`${GEMINI_UPLOAD_BASE}?key=${apiKey}`, {
    method: "POST",
    headers: {
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(bytes.byteLength),
      "X-Goog-Upload-Header-Content-Type": mimeType,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: "aim-training-clip" } }),
  });

  if (!startRes.ok) {
    const errBody = await startRes.text().catch(() => "");
    const err: any = new Error(`GEMINI_UPLOAD_START_FAILED_${startRes.status}${errBody ? ": " + errBody : ""}`);
    err.status = startRes.status;
    err.body = errBody;
    throw err;
  }

  const uploadUrl = startRes.headers.get("x-goog-upload-url");
  if (!uploadUrl) throw new Error("GEMINI_UPLOAD_URL_MISSING");

  // Passo 2: envia os bytes do vídeo e finaliza o upload.
  const uploadRes = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      "Content-Length": String(bytes.byteLength),
      "X-Goog-Upload-Offset": "0",
      "X-Goog-Upload-Command": "upload, finalize",
    },
    body: bytes,
  });

  if (!uploadRes.ok) {
    const errBody = await uploadRes.text().catch(() => "");
    const err: any = new Error(`GEMINI_UPLOAD_FAILED_${uploadRes.status}${errBody ? ": " + errBody : ""}`);
    err.status = uploadRes.status;
    err.body = errBody;
    throw err;
  }

  const uploadJson = await uploadRes.json();
  const file = uploadJson.file;
  if (!file?.name || !file?.uri) throw new Error("GEMINI_UPLOAD_MALFORMED_RESPONSE");

  // NOTA: propositalmente NÃO ficamos checando o estado do arquivo via
  // GET /files/{name} aqui. Esse endpoint (files.get / files.list) tem um
  // bug conhecido e antigo do lado do Gemini que devolve
  // 500 "Failed to convert server response to JSON" de forma intermitente
  // (às vezes persistente por dias) — ver issues abertas há +1 ano:
  //   https://github.com/googleapis/python-genai/issues/680
  //   https://github.com/googleapis/python-genai/issues/815
  //   https://github.com/google-gemini/deprecated-generative-ai-js/issues/177
  // O endpoint generateContent não tem esse problema, então deixamos ele
  // ser o único ponto que consulta o estado do arquivo — via retry, em
  // analyzeVideoWithGemini — em vez de fazer polling num endpoint quebrado.
  return file as { name: string; uri: string; mimeType: string; state?: string };
}

async function deleteGeminiFile(apiKey: string, fileName: string) {
  await fetch(`${GEMINI_API_BASE}/${fileName}?key=${apiKey}`, { method: "DELETE" });
}

// O Gemini retorna 400 FAILED_PRECONDITION quando o generateContent é
// chamado referenciando um arquivo que ainda não terminou de processar
// (estado PROCESSING, não ACTIVE). Detectamos esse caso pelo texto da
// mensagem de erro pra decidir se vale a pena tentar de novo.
function isFileNotReadyYet(status: number, errBody: string) {
  if (status !== 400 && status !== 403) return false;
  const normalized = errBody.toLowerCase();
  return (
    normalized.includes("not in an active state") ||
    normalized.includes("is still being processed") ||
    normalized.includes("processing") ||
    normalized.includes("not_found") // recém-criado, ainda não propagou
  );
}

// No 429 (RESOURCE_EXHAUSTED), o Gemini manda de volta quanto tempo esperar
// antes de tentar de novo (RetryInfo.retryDelay, ex: "42s"). Lemos esse
// valor pra decidir mais rápido se vale a pena trocar de chave.
function parseRetryDelayMs(errBody: string): number | null {
  try {
    const parsed = JSON.parse(errBody);
    const details = parsed?.error?.details;
    const retryInfo = Array.isArray(details)
      ? details.find((d: any) => typeof d?.["@type"] === "string" && d["@type"].includes("RetryInfo"))
      : null;
    const delay = retryInfo?.retryDelay;
    if (typeof delay === "string") {
      const match = delay.match(/([\d.]+)s/);
      if (match) return Math.ceil(parseFloat(match[1]) * 1000);
    }
  } catch {
    // corpo não era JSON parseável — ignora e cai no fallback do chamador.
  }
  return null;
}

/**
 * Erro especial usado pra sinalizar "essa chave estourou cota — não
 * adianta insistir nela, é preciso trocar de chave (e reenviar o vídeo)".
 */
class QuotaExceededError extends Error {
  retryDelayMs: number | null;
  constructor(message: string, retryDelayMs: number | null = null) {
    super(message);
    this.name = "QuotaExceededError";
    this.retryDelayMs = retryDelayMs;
  }
}

/**
 * Chama generateContent com o arquivo já enviado, tentando NA MESMA chave
 * (o arquivo pertence ao projeto daquela chave — não dá pra trocar de chave
 * no meio dessa função). Só re-tenta erros realmente transitórios (arquivo
 * ainda processando, 503 passageiro). Em erro de cota (429), lança
 * QuotaExceededError pro chamador decidir se troca de chave e reenvia.
 */
async function analyzeVideoWithGemini(
  apiKey: string,
  file: { uri: string; mimeType: string },
  context: string,
  timeBudgetMs: number
) {
  const userText = context?.trim()
    ? `Contexto enviado pelo jogador: ${context.trim()}`
    : "O jogador não escreveu nenhum contexto adicional. Analise o vídeo livremente.";

  const startedAt = Date.now();
  let attempt = 0;

  while (true) {
    const res = await fetch(
      `${GEMINI_API_BASE}/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [
            {
              role: "user",
              parts: [
                { file_data: { mime_type: file.mimeType, file_uri: file.uri } },
                { text: userText },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.6,
          },
        }),
      }
    );

    if (res.ok) {
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error("GEMINI_EMPTY_RESPONSE");
      const cleaned = text.replace(/```json|```/g, "").trim();
      return JSON.parse(cleaned);
    }

    attempt += 1;
    const errBody = await res.text().catch(() => "");
    console.error("Gemini generateContent error:", res.status, errBody, `(tentativa ${attempt})`);

    const { isOverload, isQuota } = classifyHttpError(res.status, errBody);

    if (isQuota) {
      // Cota estourada NESSA chave: não adianta insistir com ela — sinaliza
      // pro chamador trocar de chave (o que implica reenviar o vídeo).
      throw new QuotaExceededError(
        `GEMINI_QUOTA_EXCEEDED_${res.status}${errBody ? ": " + errBody : ""}`,
        parseRetryDelayMs(errBody)
      );
    }

    const elapsed = Date.now() - startedAt;
    const remainingBudget = timeBudgetMs - elapsed;

    if (remainingBudget <= 0) {
      throw new Error(`GEMINI_GENERATE_FAILED_${res.status}${errBody ? ": " + errBody : ""}`);
    }

    const fileNotReady = isFileNotReadyYet(res.status, errBody);
    const isTransientServerError = res.status >= 500;

    if ((fileNotReady || isOverload || isTransientServerError) && remainingBudget > 3000) {
      // Espera espaçada (3s a 8s) pra não gastar cota só tentando de novo
      // enquanto o arquivo processa.
      const wait = Math.min(3000 + attempt * 1500, 8000);
      await sleep(Math.min(wait, remainingBudget - 1000));
      continue;
    }

    throw new Error(`GEMINI_GENERATE_FAILED_${res.status}${errBody ? ": " + errBody : ""}`);
  }
}

/** Tenta o fluxo completo (upload + análise) com UMA chave específica. */
async function runFullAttempt(
  state: KeyState,
  bytes: Uint8Array,
  mimeType: string,
  context: string,
  timeBudgetMs: number
) {
  let geminiFileName: string | null = null;
  try {
    const geminiFile = await uploadVideoToGemini(state.key, bytes, mimeType);
    geminiFileName = geminiFile.name;

    const result = await analyzeVideoWithGemini(state.key, geminiFile, context, timeBudgetMs);
    return result;
  } finally {
    // Limpa o arquivo no Gemini depois da análise (ele expiraria em 48h de
    // qualquer forma, mas é mais limpo não deixar acumulando).
    if (geminiFileName) {
      deleteGeminiFile(state.key, geminiFileName).catch(() => {});
    }
  }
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
    const form = await req.formData();
    const videoEntry = form.get("video");
    const context = (form.get("context") as string) || "";

    if (!(videoEntry instanceof File)) {
      return jsonResponse({ error: "MISSING_VIDEO" }, 400);
    }

    if (videoEntry.size === 0) {
      return jsonResponse({ error: "EMPTY_VIDEO" }, 400);
    }

    if (videoEntry.size > MAX_VIDEO_BYTES) {
      return jsonResponse({ error: "VIDEO_TOO_LARGE" }, 400);
    }

    const mimeType = videoEntry.type || "video/mp4";
    const bytes = new Uint8Array(await videoEntry.arrayBuffer());

    const total = totalKeys();
    console.log(`[analyze-video-clip] Pool com ${getApiKeyCount()} chave(s) Gemini configurada(s).`);

    const overallStart = Date.now();
    let lastError: unknown = null;

    for (let keyAttempt = 0; keyAttempt < total; keyAttempt++) {
      const remainingOverall = TOTAL_TIME_BUDGET_MS - (Date.now() - overallStart);
      // Sem tempo suficiente pra mais uma tentativa completa (upload +
      // margem mínima pra análise) — desiste antes de estourar o timeout
      // da Edge Function.
      if (remainingOverall <= 15_000) break;

      const state = pickNextAvailableState();

      try {
        const result = await runFullAttempt(
          state,
          bytes,
          mimeType,
          context,
          Math.max(remainingOverall - 10_000, 15_000) // folga pra upload + delete + resposta
        );

        // Log best-effort — não bloqueia nem falha a resposta.
        logActivity(sessionToken, { hasContext: !!context });

        return jsonResponse(result);
      } catch (err: any) {
        lastError = err;

        const isQuotaError = err?.name === "QuotaExceededError";
        const uploadStatus = typeof err?.status === "number" ? err.status : null;
        const uploadRetryable =
          uploadStatus !== null && classifyHttpError(uploadStatus, err?.body || "").isRetryable;

        if (isQuotaError || uploadRetryable) {
          cooldownKey(state, true);
          console.warn(
            `[gemini] Chave #${keyNumber(state)}/${total} sem cota (${
              isQuotaError ? "geração" : "upload"
            }) — tentando a próxima.`
          );
          continue; // troca de chave e reenvia o vídeo do zero
        }

        // Erro que não é de cota (ex: vídeo inválido, resposta malformada)
        // — não adianta trocar de chave.
        break;
      }
    }

    console.error(lastError);
    const message = lastError instanceof Error ? lastError.message : "INTERNAL_ERROR";
    return jsonResponse({ error: message }, 500);
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "INTERNAL_ERROR";
    return jsonResponse({ error: message }, 500);
  }
});