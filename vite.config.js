import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { obfuscator } from "rollup-obfuscator";

// ============================================================================
// Build de produção: ofuscação (rollup-obfuscator) SEM terser depois.
//
// DUAS CAUSAS achadas (testadas localmente com o projeto real):
//
// 1) O rollup-obfuscator filtra arquivos por `include`/`exclude`. O padrão
//    da lib é include: ["**/*.js", "**/*.ts"] — isso NÃO bate com .jsx nem
//    com os módulos internos que o Vite gera para dependências CJS (ex:
//    ".../react/index.js?commonjs-proxy"). Resultado: o App.jsx inteiro (e
//    o react-dom, lodash etc.) eram simplesmente ignorados pelo filtro —
//    é por isso que o "código ofuscado" no DevTools era, na real, só o
//    react-dom minificado normal (nomes curtos tipo xl/wl/Fl são o próprio
//    código-fonte do React, não algo nosso). Corrigido abaixo com um
//    include explícito cobrindo .jsx e exclude: [] (sem pular node_modules).
//
// 2) MESMO corrigindo o filtro acima, se o Terser rodar DEPOIS do
//    obfuscator (que é o que `build.minify: "terser"` fazia), o Terser
//    re-empacota TODOS os nomes de variável de novo (mangle), e o
//    compress dele consegue desmontar boa parte do control-flow
//    flattening e otimizar/eliminar o dead-code-injection — ele não sabe
//    que aquilo era proposital, só vê "código estranho" e simplifica.
//    Testei: com include/exclude corrigidos só, o bundle final continua
//    sem nenhum identificador _0x. Desligando o terser (minify:false) e
//    deixando o próprio obfuscator compactar (compact:true já faz isso),
//    o bundle final passa a ter dezenas de milhares de identificadores
//    _0x e a estrutura ofuscada sobrevive. Por isso removi minify:"terser"
//    abaixo — o obfuscator agora é o único "minificador" do build.
//
// Trade-off: sem terser, o bundle fica maior (o control-flow-flattening e
// o dead-code-injection do obfuscator geram bastante código a mais que o
// terser removeria). Se o tamanho do bundle importar mais que a proteção
// contra leitura casual, dá pra reduzir controlFlowFlatteningThreshold e
// deadCodeInjectionThreshold, ou tirar deadCodeInjection de vez.
// ============================================================================

export default defineConfig({
  plugins: [
    react(),
    process.env.NODE_ENV !== "development" &&
      obfuscator({
        // Sem isso, .jsx e os módulos CJS-proxy do Vite ficam de fora.
        include: ["**/*.js", "**/*.jsx", "**/*.ts", "**/*.tsx"],
        exclude: [],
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
    // IMPORTANTE: sem terser depois do obfuscator (ver explicação acima).
    // O próprio obfuscator com compact:true já reduz espaços/quebras de
    // linha; não é tão agressivo quanto terser, mas não desfaz a ofuscação.
    minify: false,
    sourcemap: false, // sourcemap de produção anularia a ofuscação
  },
});