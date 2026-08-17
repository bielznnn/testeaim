// ============================================================================
// "HWID" no navegador = fingerprint do dispositivo/navegador.
//
// IMPORTANTE (limite físico, não falta de código): um navegador não expõe
// identificadores reais de hardware. O que fazemos é combinar sinais do
// dispositivo/GPU/tela num hash ESTÁVEL e 100% DETERMINÍSTICO — sem nenhum
// valor aleatório salvo localmente. Isso garante que, para o MESMO
// dispositivo, o hash final é sempre igual, independente do navegador, de
// estar em guia anônima, ou de localStorage ter sido limpo.
//
// Removemos de propósito navigator.userAgent e navigator.language do cálculo,
// porque esses dois sinais mudam MUITO entre navegadores diferentes no mesmo
// PC (Chrome vs Firefox vs Edge) e eram parte do motivo do HWID variar.
// Os sinais restantes (GPU, tela, timezone, canvas) tendem a ser os mais
// parecidos entre navegadores diferentes na mesma máquina — mas não há
// garantia de 100% de igualdade entre navegadores distintos: isso é
// proteção anti-tracking deles, não falha daqui.
// ============================================================================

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

// Sinais que tendem a ser estáveis PARA O MESMO DISPOSITIVO. Não incluímos
// nada gerado em tempo de execução (sem random, sem timestamp, sem UA/idioma).
async function computeRawFingerprint() {
  const parts = [
    navigator.hardwareConcurrency || "",
    // navigator.deviceMemory foi removido: não existe no Firefox (sempre
    // undefined) e no Chrome/Edge pode variar entre sessões conforme o
    // modo de energia do sistema — era uma das causas do HWID mudar no
    // mesmo PC.
    String(screen.width) + "x" + String(screen.height) + "x" + String(screen.colorDepth),
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    getWebglRenderer(),
    getCanvasFingerprint(),
  ];
  return parts.join("###");
}

// Sempre recalcula (não lê/escreve localStorage) — determinístico para o
// mesmo dispositivo, em qualquer navegador ou guia anônima.
export async function getDeviceId() {
  const raw = await computeRawFingerprint();
  return sha256(raw);
}