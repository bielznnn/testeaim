// Edge Function: get-protected-content
// Só devolve o conteúdo pago DEPOIS de validar o token de sessão no banco
// (validate_session), usando a service_role key (nunca exposta ao cliente).
//
// Não recebemos mais x-hwid aqui. O vínculo com o dispositivo já é
// decidido no momento do login, dentro de login_account/register_account
// (fingerprint difuso — dispositivo novo que não bate é bloqueado ali).
// Esta função só confirma que a sessão daquele login continua válida (não
// expirou, não foi revogada, o dispositivo continua "trusted").

import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*", // troque pelo seu domínio em produção
  "Access-Control-Allow-Headers": "authorization, x-session-token, content-type, apikey, x-client-info",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  try {
    const token = req.headers.get("x-session-token");

    if (!token) {
      return new Response(JSON.stringify({ error: "missing_session" }), {
        status: 401,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // Revalida no banco — a Edge Function nunca confia em nada vindo do
    // cliente sem checar contra o Postgres primeiro.
    const { data: validation, error: validationError } = await admin.rpc(
      "validate_session",
      { p_token: token }
    );

    const row = Array.isArray(validation) ? validation[0] : validation;
    const ok = row?.ok;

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