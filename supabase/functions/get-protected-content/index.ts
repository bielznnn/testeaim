// Edge Function: get-protected-content
// Só devolve o conteúdo pago (CATEGORIES, ROTINA_ITEMS, benchmarks etc.)
// DEPOIS de validar token de sessão + HWID no banco, usando a service_role
// key (nunca exposta ao cliente). Sem sessão válida, o JSON nem sai daqui —
// diferente do modelo antigo, onde tudo já vinha dentro do bundle público.

import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*", // troque pelo seu domínio em produção
  "Access-Control-Allow-Headers": "authorization, x-hwid, x-session-token, content-type, apikey, x-client-info",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  try {
    const token = req.headers.get("x-session-token");
    const hwid = req.headers.get("x-hwid");

    if (!token || !hwid) {
      return new Response(JSON.stringify({ error: "missing_session" }), {
        status: 401,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // Revalida no banco — a Edge Function nunca confia em nada vindo do
    // cliente sem checar contra o Postgres primeiro.
    //
    // Nota sobre IP: validate_session() também atualiza o IP da sessão via
    // get_request_ip() no Postgres, mas quando chamado a partir DAQUI o IP
    // capturado é o desta Edge Function (server-to-server), não o do
    // navegador do usuário — isso é esperado e não é um problema, porque o
    // IP "de verdade" já foi registrado no login (login_account) e na
    // revalidação de sessão feita direto do browser no mount do app
    // (revalidateSession -> supabase.rpc, sem passar por Edge Function).
    const { data: validation, error: validationError } = await admin.rpc(
      "validate_session",
      { p_token: token, p_hwid: hwid }
    );

    const ok = Array.isArray(validation) ? validation[0]?.ok : validation?.ok;

    if (validationError || !ok) {
      return new Response(JSON.stringify({ error: "invalid_session" }), {
        status: 401,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
      });
    }

    // Sessão válida: agora sim busca o conteúdo protegido.
    const { data: rows, error: contentError } = await admin
      .from("protected_content")
      .select("slug, payload");

    if (contentError) {
      return new Response(JSON.stringify({ error: "content_fetch_failed" }), {
        status: 500,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
      });
    }

    const content: Record<string, unknown> = {};
    for (const row of rows ?? []) {
      content[row.slug] = row.payload;
    }

    return new Response(JSON.stringify({ content }), {
      status: 200,
      headers: { ...CORS_HEADERS, "content-type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: "unexpected_error" }), {
      status: 500,
      headers: { ...CORS_HEADERS, "content-type": "application/json" },
    });
  }
});