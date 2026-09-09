// ============================================================================
// _shared/gemini-pool.ts
//
// Pool de chaves GEMINI_API_KEY com rotação automática — portado da MESMA
// lógica usada em server/services/gemini.js do sistema principal (Gyle):
// mesmas convenções de variável de ambiente, mesmo critério de quando trocar
// de chave (cota/rate limit vs overload do modelo) e mesmo esquema de
// cooldown por chave.
//
// Diferença: aqui chamamos a API do Gemini via fetch puro (é como as Edge
// Functions deste projeto já funcionavam), então classificamos o erro pelo
// status HTTP + corpo da resposta, em vez de pela exception do SDK
// @google/genai.
//
// ===================================================================
// FORMAS DE CONFIGURAR (pode misturar todas, exatamente como no Gyle):
//
//   1) Chave única "clássica":
//      GEMINI_API_KEY=chave1
//
//   2) Lista separada por vírgula/quebra de linha:
//      GEMINI_API_KEYS=chave1,chave2,chave3
//
//   3) Chaves numeradas (até GEMINI_API_KEY_29 — aumentado de 20 pra 29
//      neste projeto pra caber o pool atual):
//      GEMINI_API_KEY_1=chave1
//      GEMINI_API_KEY_2=chave2
//      ...
//      GEMINI_API_KEY_29=chave29
//
// Configure com: supabase secrets set GEMINI_API_KEY_1=... GEMINI_API_KEY_2=...
// ===================================================================

const MAX_NUMBERED_KEYS = 29; // era 20 no gemini.js original; aumentado pro seu pool de 29 chaves
const PLACEHOLDER_VALUES = new Set(["", "sua-chave-aqui"]);

function isValidKey(key: string | undefined | null): key is string {
  return Boolean(key && key.trim().length > 10 && !PLACEHOLDER_VALUES.has(key.trim()));
}

function loadApiKeys(): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();

  const addKey = (raw: string | undefined | null) => {
    const key = (raw || "").trim();
    if (isValidKey(key) && !seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
  };

  // Chave única "clássica"
  addKey(Deno.env.get("GEMINI_API_KEY"));

  // Lista separada por vírgula ou quebra de linha
  const listEnv = Deno.env.get("GEMINI_API_KEYS");
  if (listEnv) {
    listEnv.split(/[,\n]/).forEach(addKey);
  }

  // Chaves numeradas GEMINI_API_KEY_1 .. GEMINI_API_KEY_29
  for (let i = 1; i <= MAX_NUMBERED_KEYS; i++) {
    addKey(Deno.env.get(`GEMINI_API_KEY_${i}`));
  }

  return keys;
}

export type KeyState = {
  key: string;
  cooldownUntil: number;
};

// Carregado uma vez por instância "quente" da Edge Function (mesmo
// comportamento de módulo singleton do gemini.js original).
const API_KEYS = loadApiKeys();
const keyState: KeyState[] = API_KEYS.map((key) => ({ key, cooldownUntil: 0 }));
let nextKeyIndex = 0;

export function hasApiKey(): boolean {
  return API_KEYS.length > 0;
}

export function getApiKeyCount(): number {
  return API_KEYS.length;
}

export function totalKeys(): number {
  return keyState.length;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Classifica um erro HTTP vindo da API do Gemini (status + corpo da
 * resposta), com o MESMO critério de isOverload/isQuota do gemini.js:
 * - isOverload: 503 / "unavailable" / "overloaded" / "high demand"
 *   (problema do modelo, não da chave)
 * - isQuota: 429 / "resource_exhausted" / "quota" / "rate limit" /
 *   "too many requests" (problema específico daquela chave/projeto)
 */
export function classifyHttpError(status: number, body: string) {
  const b = (body || "").toLowerCase();
  const isOverload =
    status === 503 ||
    b.includes("unavailable") ||
    b.includes("overloaded") ||
    b.includes("high demand");
  const isQuota =
    status === 429 ||
    b.includes("resource_exhausted") ||
    b.includes("quota") ||
    b.includes("rate limit") ||
    b.includes("too many requests");
  return { isOverload, isQuota, isRetryable: isOverload || isQuota };
}

/**
 * Escolhe a próxima chave disponível (round-robin, pulando as que estão em
 * cooldown por terem batido em cota/overload recentemente).
 */
export function pickNextAvailableState(): KeyState {
  const now = Date.now();
  const total = keyState.length;
  for (let i = 0; i < total; i++) {
    const idx = (nextKeyIndex + i) % total;
    const state = keyState[idx];
    if (state.cooldownUntil <= now) {
      nextKeyIndex = (idx + 1) % total;
      return state;
    }
  }
  // Todas em cooldown: usa a que sai do cooldown mais cedo mesmo assim —
  // é melhor tentar do que falhar sem tentar (mesmo comportamento do Gyle).
  return keyState.reduce((a, b) => (a.cooldownUntil <= b.cooldownUntil ? a : b));
}

/**
 * Coloca uma chave em cooldown depois de um erro retryable. Cota estourada
 * (isQuota=true) fica de molho mais tempo (60s); overload é do modelo, não
 * da chave, então o cooldown é bem mais curto (8s) — mesmos valores do
 * gemini.js original.
 */
export function cooldownKey(state: KeyState, isQuota: boolean) {
  state.cooldownUntil = Date.now() + (isQuota ? 60_000 : 8_000);
}

export function keyNumber(state: KeyState): number {
  return keyState.indexOf(state) + 1;
}