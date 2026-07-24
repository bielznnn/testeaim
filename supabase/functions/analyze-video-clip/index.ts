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
// SETUP:
//   1. Crie uma chave em https://aistudio.google.com/apikey
//   2. supabase secrets set GEMINI_API_KEY=SUA_CHAVE
//   3. supabase functions deploy analyze-video-clip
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
// ============================================================================

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GEMINI_MODEL = "gemini-flash-latest";
const GEMINI_UPLOAD_BASE = "https://generativelanguage.googleapis.com/upload/v1beta/files";
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

// ~45MB de folga. Ajuste conforme o limite de payload/timeout do seu projeto
// Supabase (confira a documentação atual do seu plano).
const MAX_VIDEO_BYTES = 45 * 1024 * 1024;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
    throw new Error("GEMINI_UPLOAD_START_FAILED_" + startRes.status);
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
    throw new Error("GEMINI_UPLOAD_FAILED_" + uploadRes.status);
  }

  const uploadJson = await uploadRes.json();
  let file = uploadJson.file;
  if (!file?.name || !file?.uri) throw new Error("GEMINI_UPLOAD_MALFORMED_RESPONSE");

  // Passo 3: espera o Gemini terminar de processar o vídeo (estado ACTIVE).
  let attempts = 0;
  while (file.state === "PROCESSING" && attempts < 30) {
    await sleep(2000);
    const checkRes = await fetch(`${GEMINI_API_BASE}/${file.name}?key=${apiKey}`);
    if (!checkRes.ok) throw new Error("GEMINI_FILE_STATUS_CHECK_FAILED_" + checkRes.status);
    file = await checkRes.json();
    attempts += 1;
  }

  if (file.state !== "ACTIVE") {
    throw new Error("GEMINI_FILE_NOT_READY_" + (file.state || "UNKNOWN"));
  }

  return file as { name: string; uri: string; mimeType: string };
}

async function deleteGeminiFile(apiKey: string, fileName: string) {
  await fetch(`${GEMINI_API_BASE}/${fileName}?key=${apiKey}`, { method: "DELETE" });
}

async function analyzeVideoWithGemini(
  apiKey: string,
  file: { uri: string; mimeType: string },
  context: string
) {
  const userText = context?.trim()
    ? `Contexto enviado pelo jogador: ${context.trim()}`
    : "O jogador não escreveu nenhum contexto adicional. Analise o vídeo livremente.";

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

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    console.error("Gemini generateContent error:", res.status, errBody);
    throw new Error("GEMINI_GENERATE_FAILED_" + res.status);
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

  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) {
    return jsonResponse({ error: "MISSING_GEMINI_API_KEY" }, 500);
  }

  let geminiFileName: string | null = null;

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

    const geminiFile = await uploadVideoToGemini(apiKey, bytes, mimeType);
    geminiFileName = geminiFile.name;

    const result = await analyzeVideoWithGemini(apiKey, geminiFile, context);

    return jsonResponse(result);
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "INTERNAL_ERROR";
    return jsonResponse({ error: message }, 500);
  } finally {
    // Limpa o arquivo no Gemini depois da análise (ele expiraria em 48h de
    // qualquer forma, mas é mais limpo não deixar acumulando).
    if (geminiFileName) {
      deleteGeminiFile(apiKey, geminiFileName).catch(() => {});
    }
  }
});