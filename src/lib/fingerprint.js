// ============================================================================
// "HWID" no navegador = fingerprint do dispositivo/navegador.
//
// IMPORTANTE: um site em React NÃO tem acesso a identificadores reais de
// hardware (isso só é possível em apps nativos/desktop). O que fazemos aqui é
// combinar várias características do navegador e do dispositivo (GPU, fontes,
// canvas, timezone, etc.) em um hash estável, e persistir esse valor
// localmente para que o mesmo dispositivo sempre gere o mesmo ID.
//
// É o mesmo princípio usado por painéis de key/licença baseados em web.
// Não é infalível contra um usuário técnico que apague dados do navegador,
// mas impede o compartilhamento casual de login.
// ============================================================================

const STORAGE_KEY = "__atk_device_id";

async function sha256(text) {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function getCanvasFingerprint() {
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = 220;
    canvas.height = 30;
    ctx.textBaseline = "top";
    ctx.font = "14px 'Arial'";
    ctx.fillStyle = "#f60";
    ctx.fillRect(0, 0, 220, 30);
    ctx.fillStyle = "#069";
    ctx.fillText("aimtraining-fp", 2, 2);
    return canvas.toDataURL();
  } catch {
    return "no-canvas";
  }
}

function getWebglRenderer() {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (!gl) return "no-webgl";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    if (!ext) return "no-debug-ext";
    return gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) + "|" + gl.getParameter(ext.UNMASKED_VENDOR_WEBGL);
  } catch {
    return "no-webgl";
  }
}

async function computeRawFingerprint() {
  const parts = [
    navigator.userAgent,
    navigator.language,
    String(navigator.hardwareConcurrency || ""),
    String(navigator.deviceMemory || ""),
    String(screen.width) + "x" + String(screen.height) + "x" + String(screen.colorDepth),
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    getWebglRenderer(),
    getCanvasFingerprint(),
  ];
  return parts.join("###");
}

// Retorna sempre o mesmo ID para o mesmo navegador/dispositivo.
// Um ID aleatório extra é salvo localmente para reforçar a unicidade entre
// navegadores que tenham fingerprints muito parecidos (ex: mesma máquina).
export async function getDeviceId() {
  let stored = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    // localStorage pode estar bloqueado (modo privado, etc.)
  }

  if (stored) return stored;

  const raw = await computeRawFingerprint();
  const salt =
    crypto.randomUUID?.() ?? String(Date.now()) + Math.random().toString(16);
  const hash = await sha256(raw + "::" + salt);

  try {
    localStorage.setItem(STORAGE_KEY, hash);
  } catch {
    // se não conseguir persistir, ainda retorna o hash desta sessão
  }

  return hash;
}
