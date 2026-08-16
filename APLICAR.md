# Checklist para aplicar tudo

## 1. Banco (Supabase → SQL Editor)
Rode nesta ordem:
1. `supabase/schema_patch.sql` — **v2, já ajustado ao seu `schema.sql` real**
   (tabelas `licenses`/`accounts` que você enviou). Cria a tabela `sessions`,
   dropa e recria `login_account`/`register_account` (agora emitem token —
   precisava de `DROP FUNCTION` antes porque o Postgres não deixa mudar o
   tipo de retorno de uma função existente com `CREATE OR REPLACE`), cria
   `validate_session` e `logout_account` (novas), mantém `check_hwid_registered`
   igual, e cria `protected_content`.
   **Observação**: seu schema não tem expiração de key por tempo (`licenses`
   não tem coluna de validade) — se quiser isso no futuro, me avisa que eu
   adiciono a coluna e o check correspondente.
2. `supabase/seed_protected_content.sql` — insere `CATEGORIES` e
   `ROTINA_ITEMS` extraídos do App.jsx na tabela `protected_content`.

## 2. Edge Function
```
supabase functions deploy get-protected-content
```
**Não precisa rodar `supabase secrets set SUPABASE_SERVICE_ROLE_KEY=...`.**
Esse nome é reservado pela Supabase — a plataforma já injeta
`SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`
automaticamente dentro de toda Edge Function (por isso o CLI recusa/pula
secrets com prefixo `SUPABASE_`: você não tem permissão de sobrescrever
esses valores). O código em `get-protected-content/index.ts` já lê os dois
com `Deno.env.get("SUPABASE_URL")` e `Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")`
sem nenhuma configuração extra.

Se quiser confirmar que está chegando certo, adicione temporariamente
`console.log(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.length)` na function e
veja o log em Dashboard → Edge Functions → Logs após uma chamada — deve
aparecer um número (o tamanho da key), não `undefined`.

## 3. Front-end
```
npm install
```
(o `package.json` já lista `terser`, `rollup-obfuscator` e sua peer
dependency `javascript-obfuscator` — não precisa instalar nada à parte.)
Copie `.env.example` para `.env` e preencha `VITE_SUPABASE_URL` e
`VITE_SUPABASE_ANON_KEY` (as mesmas de sempre — a `SERVICE_ROLE_KEY` NUNCA
vai nesse arquivo, só como secret da Edge Function).

```
npm run build
```

## 4. O que mudou, resumido

| Item | Antes | Agora |
|---|---|---|
| HWID entre navegadores | Salt aleatório salvo só localmente → HWID novo em cada navegador/guia anônima | Hash determinístico (sem salt, sem UA/idioma) → mesmo hash no mesmo dispositivo, em qualquer navegador |
| Sessão | Comparação local (deviceId salvo vs atual) — bypassável escrevendo no localStorage via F12 | Token opaco emitido pelo servidor no login, reconfirmado com `validate_session` no Postgres a cada carregamento de página |
| Logout | Só apagava o localStorage — sessão "continuava válida" se alguém copiasse os dados | `logout_account` revoga a sessão no banco de verdade |
| Conteúdo pago (rotinas/categorias) | Dentro do bundle JS público, escondido só por `if (!authenticated)` — qualquer visitante baixava, autenticado ou não | Fica só no banco (`protected_content`), servido pela Edge Function `get-protected-content`, que exige sessão válida antes de devolver qualquer JSON |
| Build | Só minificação padrão do Vite (esbuild) | + terser (remove console.log/comentários) + rollup-plugin-obfuscator (control-flow flattening, strings em base64, anti-debug) |
| Limite de vídeo | 45 MB | 80 MB |

## 5. Limitações que continuam existindo (honestidade, não pra assustar)

- **Ofuscação atrasa, não impede.** Alguém insistente com um deobfuscator
  consegue reverter boa parte disso com tempo. O ganho real é contra cópia
  casual, que é a maioria dos casos.
- **HWID nunca vai ser 100% idêntico entre navegadores diferentes** (Chrome
  vs Firefox no mesmo PC, por exemplo) — isso é proteção anti-tracking deles,
  não uma falha sua. O que ficou resolvido é o HWID mudar *dentro do mesmo
  navegador* ao trocar de guia normal/anônima.
- **Sobre os 80 MB de vídeo**: se a Edge Function que recebe o upload
  bufferiza o arquivo inteiro em memória (multipart/form-data) antes de
  processar, 80 MB é seguro dentro do limite de 256 MB do Edge Function. Se
  quiser subir bem mais que isso no futuro, o caminho mais robusto é o
  cliente enviar direto pro Supabase Storage (upload assinado) em vez de
  multipart pra Edge Function.
