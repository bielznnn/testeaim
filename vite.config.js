import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { obfuscator } from "rollup-obfuscator";

// ============================================================================
// Build de produção: minificação (terser) + ofuscação (rollup-obfuscator).
//
// IMPORTANTE — ser honesto sobre o que isso resolve e o que não resolve:
// - Terser remove comentários, console.log e encurta nomes de variável.
// - O obfuscator vai além: achata o fluxo de controle (control-flow
//   flattening), transforma strings literais em arrays decodificados em
//   runtime (base64 + rotação), e injeta checagens anti-debug (debugger
//   traps). Isso derruba a leitura casual do código por ~95% das pessoas.
// - NADA disso é "impossível de ler". É JS rodando no navegador do usuário;
//   alguém insistente com um deobfuscator (ex: webcrack, synchrony) consegue
//   reverter a maior parte disso com tempo. Ofuscação atrasa, não impede.
// - Ofuscação só protege o CÓDIGO. Não protege DADOS que ainda estejam
//   embutidos no bundle. Foi por isso que migramos CATEGORIES/ROTINA_ITEMS
//   pro backend (ver ContentContext em App.jsx) — não adianta ofuscar a
//   lógica se o conteúdo pago continua indo em texto puro no JS público.
//
// Rodar antes do build: npm i -D terser rollup-obfuscator
// (rollup-obfuscator já traz o javascript-obfuscator como dependência —
// não precisa instalar ele separado.)
// ============================================================================

export default defineConfig({
  plugins: [
    react(),
    // Só roda no build de produção (vite build), nunca no dev server —
    // rodar em dev deixaria o HMR lento e o código ilegível à toa.
    process.env.NODE_ENV !== "development" &&
      obfuscator({
        options: {
          compact: true,
          controlFlowFlattening: true,
          controlFlowFlatteningThreshold: 0.75,
          deadCodeInjection: true,
          deadCodeInjectionThreshold: 0.3,
          debugProtection: true,
          debugProtectionInterval: 2000,
          disableConsoleOutput: true,
          identifierNamesGenerator: "hexadecimal",
          numbersToExpressions: true,
          renameGlobals: false,
          selfDefending: true,
          simplify: true,
          splitStrings: true,
          splitStringsChunkLength: 6,
          stringArray: true,
          stringArrayEncoding: ["base64"],
          stringArrayThreshold: 0.85,
          transformObjectKeys: true,
          unicodeEscapeSequence: false,
        },
      }),
  ].filter(Boolean),
  build: {
    minify: "terser",
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
      },
      format: {
        comments: false,
      },
    },
    sourcemap: false, // sourcemap de produção anularia a ofuscação
  },
});
