// ============================================================================
// Coleta de sinais do dispositivo.
//
// MUDANÇA DE MODELO em relação à versão anterior: aqui NÃO geramos mais um
// hash único e determinístico tratado como "HWID". Isso não existe de forma
// confiável via navegador (ver conversa) — qualquer diferença mínima entre
// Chrome/Firefox/Edge no mesmo PC já quebraria um hash fechado.
//
// Em vez disso, mandamos os componentes SEPARADOS pro servidor, que faz uma
// comparação difusa (quantos batem) contra os dispositivos já confiáveis da
// conta. Isso é o que tolera pequenas variações entre navegadores no mesmo
// PC, e o que faz sentido pro requisito de "reconhecer o mesmo dispositivo
// mesmo trocando de navegador".
//
// Limite físico que continua valendo (não tem como contornar via browser):
// - Tor Browser uniformiza esses sinais de propósito -> não vai bater com
//   o fingerprint do Chrome/Firefox do mesmo usuário, e isso é esperado.
// - Um atacante técnico pode, em teoria, forjar manualmente esses valores
//   via devtools. O que torna isso caro/não trivial pra um usuário comum
//   compartilhando key é a combinação com IP/sub-rede + bloqueio direto de
//   dispositivo novo no servidor (ver schema_device_auth.sql).
// ============================================================================

async function sha256(text) {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function getCanvasSample() {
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
    ctx.fillText("device-signals", 2, 2);
    return canvas.toDataURL();
  } catch {
    return "no-canvas";
  }
}

function getWebglInfo() {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (!gl) return { renderer: "no-webgl", vendor: "no-webgl" };
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    if (!ext) return { renderer: "no-debug-ext", vendor: "no-debug-ext" };
    return {
      renderer: String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)),
      vendor: String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)),
    };
  } catch {
    return { renderer: "no-webgl", vendor: "no-webgl" };
  }
}

// Retorna os componentes brutos (pra auditoria/debug no banco) e a versão
// achatada "chave:valor" usada na comparação difusa no servidor.
export async function collectDeviceSignals() {
  const webgl = getWebglInfo();
  const canvasHash = await sha256(getCanvasSample());

  const fingerprint = {
    cores: navigator.hardwareConcurrency || 0,
    screen: `${screen.width}x${screen.height}x${screen.colorDepth}`,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "",
    platform: navigator.platform || "",
    touch_points: navigator.maxTouchPoints || 0,
    gpu_renderer: webgl.renderer,
    gpu_vendor: webgl.vendor,
    // Sinal mais fraco de propósito (pode variar entre navegadores por
    // causa de antialiasing/fontes) — pesa pouco no score de comparação.
    canvas: canvasHash.slice(0, 16),
  };

  const fingerprint_keys = Object.entries(fingerprint).map(
    ([key, value]) => `${key}:${value}`
  );

  return { fingerprint, fingerprint_keys };
}