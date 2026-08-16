-- ============================================================================
-- SCHEMA PATCH v2 — ajustado ao seu schema.sql real (licenses + accounts).
-- Rode DEPOIS do schema.sql original (ele já deve ter rodado antes).
-- Corrige o erro "cannot change return type of existing function": as
-- funções que mudam de assinatura são derrubadas com DROP antes do CREATE.
-- ============================================================================

-- 1) Tabela de sessões: o login/registro passam a criar uma linha aqui, e é
--    o TOKEN opaco (não o HWID) que fica salvo no navegador do usuário.
create table if not exists public.sessions (
  token       text primary key default encode(gen_random_bytes(32), 'hex'),
  account_id  uuid not null references public.accounts(id) on delete cascade,
  hwid        text not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default (now() + interval '24 hours'),
  revoked_at  timestamptz
);

create index if not exists sessions_account_id_idx on public.sessions(account_id);

alter table public.sessions enable row level security;
-- Sem policy de select/insert direto pra "anon" — tudo passa pelas funções
-- RPC abaixo (security definer), nunca por acesso direto à tabela.

-- ----------------------------------------------------------------------------
-- 2) login_account: MUDA de retorno (agora inclui "token"), por isso precisa
--    dropar a versão antiga antes. Assinatura de entrada continua igual
--    (p_username, p_password, p_hwid), então nada no App.jsx que já chama
--    supabase.rpc("login_account", {...}) precisa mudar os argumentos.
-- ----------------------------------------------------------------------------
drop function if exists public.login_account(text, text, text);

create or replace function public.login_account(
  p_username text,
  p_password text,
  p_hwid text
)
returns table (success boolean, reason text, token text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_account public.accounts;
  v_token text;
begin
  select * into v_account from public.accounts where username = lower(p_username);

  if v_account.id is null then
    return query select false, 'usuario_ou_senha_invalidos', null::text;
    return;
  end if;

  if v_account.password_hash <> crypt(p_password, v_account.password_hash) then
    return query select false, 'usuario_ou_senha_invalidos', null::text;
    return;
  end if;

  if v_account.hwid <> p_hwid then
    return query select false, 'acesso_nao_autorizado', null::text;
    return;
  end if;

  update public.accounts set last_login_at = now() where id = v_account.id;

  insert into public.sessions (account_id, hwid)
  values (v_account.id, p_hwid)
  returning sessions.token into v_token;

  return query select true, 'ok', v_token;
end;
$$;

revoke all on function public.login_account(text, text, text) from public;
grant execute on function public.login_account(text, text, text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3) register_account: mesmo caso — muda o retorno, precisa dropar antes.
--    Assinatura de entrada (p_key, p_hwid, p_username, p_password) continua
--    igual à original.
-- ----------------------------------------------------------------------------
drop function if exists public.register_account(text, text, text, text);

create or replace function public.register_account(
  p_key text,
  p_hwid text,
  p_username text,
  p_password text
)
returns table (success boolean, reason text, token text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_license public.licenses;
  v_account_id uuid;
  v_token text;
begin
  if length(p_username) < 3 or length(p_password) < 4 then
    return query select false, 'dados_invalidos', null::text;
    return;
  end if;

  select * into v_license from public.licenses where key_value = p_key for update;

  if v_license.id is null then
    return query select false, 'key_invalida', null::text;
    return;
  end if;

  if v_license.used and v_license.hwid is distinct from p_hwid then
    return query select false, 'key_ja_utilizada', null::text;
    return;
  end if;

  if exists (select 1 from public.accounts where hwid = p_hwid) then
    return query select false, 'hwid_ja_possui_conta', null::text;
    return;
  end if;

  if exists (select 1 from public.accounts where username = lower(p_username)) then
    return query select false, 'usuario_ja_existe', null::text;
    return;
  end if;

  update public.licenses
    set used = true, hwid = p_hwid, used_at = now()
    where id = v_license.id;

  insert into public.accounts (username, password_hash, hwid, license_id)
  values (lower(p_username), crypt(p_password, gen_salt('bf')), p_hwid, v_license.id)
  returning id into v_account_id;

  insert into public.sessions (account_id, hwid)
  values (v_account_id, p_hwid)
  returning sessions.token into v_token;

  return query select true, 'ok', v_token;
end;
$$;

revoke all on function public.register_account(text, text, text, text) from public;
grant execute on function public.register_account(text, text, text, text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4) validate_session: função NOVA (não existia antes, então não precisa
--    de DROP). Chamada a CADA carregamento de página — reconfirma token +
--    HWID no banco. É isso que fecha o bypass antigo: antes a "sessão" de
--    24h só comparava HWID salvo vs atual, localmente, e qualquer pessoa com
--    F12 aberto conseguia forjar isso escrevendo direto no localStorage.
--    Observação: seu schema não tem expiração de key por tempo (licenses
--    não tem coluna de validade) — a única forma de "revogar" acesso hoje é
--    apagando/alterando a linha em accounts ou licenses manualmente. Se
--    quiser suporte a expiração/plano por tempo, me avisa que adiciono a
--    coluna e o check aqui.
-- ----------------------------------------------------------------------------
create or replace function public.validate_session(p_token text, p_hwid text)
returns table (ok boolean, reason text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.sessions;
begin
  select * into v_session from public.sessions where token = p_token;

  if v_session.token is null then
    return query select false, 'sessao_invalida';
    return;
  end if;
  if v_session.revoked_at is not null then
    return query select false, 'sessao_revogada';
    return;
  end if;
  if v_session.expires_at < now() then
    return query select false, 'sessao_expirada';
    return;
  end if;
  if v_session.hwid <> p_hwid then
    return query select false, 'hwid_nao_bate';
    return;
  end if;

  -- garante que a conta ainda existe (não foi deletada manualmente)
  if not exists (select 1 from public.accounts where id = v_session.account_id) then
    return query select false, 'conta_inexistente';
    return;
  end if;

  return query select true, null::text;
end;
$$;

revoke all on function public.validate_session(text, text) from public;
grant execute on function public.validate_session(text, text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5) logout_account: função NOVA. Revoga a sessão de verdade no banco (antes
--    só apagava o localStorage — o "acesso" continuava tecnicamente válido
--    se alguém tivesse copiado os dados salvos).
-- ----------------------------------------------------------------------------
create or replace function public.logout_account(p_token text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.sessions set revoked_at = now() where token = p_token and revoked_at is null;
$$;

revoke all on function public.logout_account(text) from public;
grant execute on function public.logout_account(text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6) check_hwid_registered: retorno (boolean) não muda, então CREATE OR
--    REPLACE funciona sem DROP. Mantida igual à original (já checava só
--    existência, que é tudo que faz sentido pro seu schema — não há
--    "validade" de key por tempo).
-- ----------------------------------------------------------------------------
create or replace function public.check_hwid_registered(p_hwid text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (select 1 from public.accounts where hwid = p_hwid);
$$;

revoke all on function public.check_hwid_registered(text) from public;
grant execute on function public.check_hwid_registered(text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7) Conteúdo pago — sai do bundle JS público e vai pro banco. Só é lido
--    pela Edge Function get-protected-content (via service_role), nunca
--    direto pela anon key — sem policy de select aqui, RLS bloqueia tudo.
-- ----------------------------------------------------------------------------
create table if not exists public.protected_content (
  slug        text primary key,   -- 'categories' | 'rotina_items'
  payload     jsonb not null,
  updated_at  timestamptz not null default now()
);

alter table public.protected_content enable row level security;
