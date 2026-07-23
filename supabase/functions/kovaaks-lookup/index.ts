// ============================================================================
// kovaaks-lookup — Supabase Edge Function
//
// Recebe um link/vanity/SteamID64 do Steam, resolve o perfil via Steam
// Community (endpoint XML público, sem precisar de API key) e busca o
// progresso de um benchmark do KovaaK's usando o SteamID64 — tudo isso
// rodando no servidor porque o navegador não consegue chamar essas APIs
// direto (CORS bloqueia).
//
// IMPORTANTE: a API do KovaaK's usada aqui (kovaaks.com/webapp-backend/...)
// é NÃO-OFICIAL. A estrutura de "categorias"/"cenários" do JSON é estável
// (documentada pela comunidade), mas nomes de tier customizados como
// "Prophet/Saint/Angelic" (que aparecem em alguns benchmarks de terceiros,
// ex. AIMERZ+) não vêm dessa API pública — esses nomes normalmente são
// definidos pelo autor do benchmark e cacheados por sites como o evxl.app,
// que não expõe API própria. Por isso aqui devolvemos os dados crus
// (score, rank, rank_maxes) e deixamos o front-end desenhar a progressão.
// ============================================================================

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

// --- Extrai vanity ou steamId64 de qualquer formato que o usuário cole -----
function parseSteamInput(raw: string): { kind: "id64" | "vanity"; value: string } | null {
  const input = raw.trim();
  if (!input) return null;

  // URL completa: steamcommunity.com/profiles/765... ou /id/vanity
  const urlMatch = input.match(
    /steamcommunity\.com\/(profiles|id)\/([^\/\?\s]+)/i
  );
  if (urlMatch) {
    const [, kindPart, value] = urlMatch;
    return kindPart.toLowerCase() === "profiles"
      ? { kind: "id64", value }
      : { kind: "vanity", value };
  }

  // SteamID64 puro (17 dígitos, geralmente começa com 7656119)
  if (/^\d{17}$/.test(input)) {
    return { kind: "id64", value: input };
  }

  // Qualquer outra coisa: trata como vanity name
  return { kind: "vanity", value: input.replace(/^\/+|\/+$/g, "") };
}

// --- Resolve o perfil da Steam via endpoint XML público (sem API key) -----
async function resolveSteamProfile(parsed: { kind: "id64" | "vanity"; value: string }) {
  const url =
    parsed.kind === "id64"
      ? `https://steamcommunity.com/profiles/${encodeURIComponent(parsed.value)}?xml=1`
      : `https://steamcommunity.com/id/${encodeURIComponent(parsed.value)}?xml=1`;

  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; aimtraining-site/1.0)" },
  });
  if (!res.ok) throw new Error("STEAM_FETCH_FAILED");

  const xml = await res.text();

  // Perfil inexistente / privado
  if (/<error>/i.test(xml)) {
    const errorMatch = xml.match(/<error>([\s\S]*?)<\/error>/i);
    throw new Error(errorMatch ? `STEAM_ERROR: ${errorMatch[1]}` : "STEAM_ERROR");
  }

  const pick = (tag: string) => {
    const m = xml.match(new RegExp(`<${tag}><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${tag}>`, "i"))
      || xml.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, "i"));
    return m ? m[1].trim() : null;
  };

  const steamID64 = pick("steamID64");
  const personaName = pick("steamID");
  const avatarFull = pick("avatarFull");
  const avatarMedium = pick("avatarMedium");
  const memberSince = pick("memberSince");
  const stateMessage = pick("onlineState") || pick("stateMessage");
  const isPrivate = /privacyState>\s*private/i.test(xml);

  if (!steamID64) throw new Error("STEAM_ID_NOT_FOUND");

  return {
    steamId64: steamID64,
    personaName: personaName || "Steam User",
    avatarFull: avatarFull || avatarMedium || null,
    memberSince,
    isPrivate,
    profileUrl:
      parsed.kind === "vanity"
        ? `https://steamcommunity.com/id/${parsed.value}`
        : `https://steamcommunity.com/profiles/${steamID64}`,
  };
}

// --- Busca o progresso de benchmark do KovaaK's pelo SteamID64 -------------
async function fetchBenchmarkProgress(steamId64: string, benchmarkId: number) {
  const url =
    `https://kovaaks.com/webapp-backend/benchmarks/player-progress-rank-benchmark` +
    `?benchmarkId=${encodeURIComponent(String(benchmarkId))}&steamId=${encodeURIComponent(steamId64)}&page=0&max=200`;

  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 (compatible; aimtraining-site/1.0)" },
  });

  if (res.status === 404) return null; // jogador nunca jogou esse benchmark
  if (!res.ok) throw new Error("KOVAAKS_FETCH_FAILED_" + res.status);

  const data = await res.json();
  return data;
}

// --- Busca a lista de benchmarks conhecidos que o jogador já jogou --------
// (usa a mesma rota, mas por enquanto a API pública só resolve isso por
// username do webapp — não por steamId — então essa função fica pronta
// pra quando tivermos esse dado; hoje o front usa uma lista fixa de
// benchmarks populares + campo de ID customizado.)

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "METHOD_NOT_ALLOWED" }, 405);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const steamInput = String(body?.steamInput || "").trim();
    const benchmarkId = Number(body?.benchmarkId);

    if (!steamInput) {
      return jsonResponse({ error: "MISSING_STEAM_INPUT" }, 400);
    }

    const parsed = parseSteamInput(steamInput);
    if (!parsed) {
      return jsonResponse({ error: "INVALID_STEAM_INPUT" }, 400);
    }

    let steamProfile;
    try {
      steamProfile = await resolveSteamProfile(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : "STEAM_ERROR";
      return jsonResponse({ error: message }, 404);
    }

    let benchmark = null;
    let benchmarkError: string | null = null;
    if (Number.isFinite(benchmarkId) && benchmarkId > 0) {
      try {
        benchmark = await fetchBenchmarkProgress(steamProfile.steamId64, benchmarkId);
      } catch (err) {
        benchmarkError = err instanceof Error ? err.message : "KOVAAKS_ERROR";
      }
    }

    return jsonResponse({
      steam: steamProfile,
      benchmark,
      benchmarkError,
    });
  } catch (err) {
    console.error(err);
    return jsonResponse({ error: "INTERNAL_ERROR" }, 500);
  }
});