-- ============================================================================
-- AIM TRAINING — Schema Supabase (keys + contas + HWID lock)
-- ============================================================================
-- Rode este arquivo inteiro no SQL Editor do seu projeto Supabase
-- (Dashboard -> SQL Editor -> New query -> cole tudo -> Run).
-- ============================================================================

-- Extensão para gerar hash de senha (bcrypt via pgcrypto)
create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Tabela de KEYS (licenças)
-- ----------------------------------------------------------------------------
create table if not exists public.licenses (
  id          uuid primary key default gen_random_uuid(),
  key_value   text not null unique,          -- a key que você distribui (ex: "AIM-XXXX-XXXX")
  used        boolean not null default false,
  hwid        text,                          -- preenchido quando a key é registrada
  created_at  timestamptz not null default now(),
  used_at     timestamptz
);

-- ----------------------------------------------------------------------------
-- Tabela de CONTAS (usuário/senha vinculados a uma key + hwid)
-- ----------------------------------------------------------------------------
create table if not exists public.accounts (
  id            uuid primary key default gen_random_uuid(),
  username      text not null unique,
  password_hash text not null,               -- bcrypt, nunca texto puro
  hwid          text not null,
  license_id    uuid not null references public.licenses(id),
  created_at    timestamptz not null default now(),
  last_login_at timestamptz
);

create unique index if not exists accounts_hwid_unique on public.accounts (hwid);

-- ----------------------------------------------------------------------------
-- RLS: bloqueia qualquer leitura/escrita direta nas tabelas via anon key.
-- Todo acesso deve passar pelas funções RPC abaixo (security definer).
-- ----------------------------------------------------------------------------
alter table public.licenses enable row level security;
alter table public.accounts enable row level security;
-- Nenhuma policy é criada -> nenhuma linha é visível/editável diretamente.

-- ============================================================================
-- FUNÇÕES RPC (rodam com privilégio do dono, ignorando RLS, mas de forma
-- controlada: cada função só faz exatamente a validação necessária)
-- ============================================================================

-- 1) Verifica se o HWID atual já possui conta registrada
create or replace function public.check_hwid_registered(p_hwid text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (select 1 from public.accounts where hwid = p_hwid);
$$;

-- 2) Valida uma key (existe e ainda não foi usada, OU já pertence a este hwid)
create or replace function public.validate_key(p_key text, p_hwid text)
returns table (valid boolean, reason text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_license public.licenses;
begin
  select * into v_license from public.licenses where key_value = p_key;

  if v_license.id is null then
    return query select false, 'key_invalida';
    return;
  end if;

  if v_license.used and v_license.hwid is distinct from p_hwid then
    return query select false, 'key_ja_utilizada';
    return;
  end if;

  if exists (select 1 from public.accounts where hwid = p_hwid) then
    return query select false, 'hwid_ja_possui_conta';
    return;
  end if;

  return query select true, 'ok';
end;
$$;

-- 3) Registra a key (vincula o hwid a ela) e cria a conta (usuário/senha)
--    em uma única transação atômica.
create or replace function public.register_account(
  p_key text,
  p_hwid text,
  p_username text,
  p_password text
)
returns table (success boolean, reason text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_license public.licenses;
begin
  if length(p_username) < 3 or length(p_password) < 4 then
    return query select false, 'dados_invalidos';
    return;
  end if;

  select * into v_license from public.licenses where key_value = p_key for update;

  if v_license.id is null then
    return query select false, 'key_invalida';
    return;
  end if;

  if v_license.used and v_license.hwid is distinct from p_hwid then
    return query select false, 'key_ja_utilizada';
    return;
  end if;

  if exists (select 1 from public.accounts where hwid = p_hwid) then
    return query select false, 'hwid_ja_possui_conta';
    return;
  end if;

  if exists (select 1 from public.accounts where username = lower(p_username)) then
    return query select false, 'usuario_ja_existe';
    return;
  end if;

  update public.licenses
    set used = true, hwid = p_hwid, used_at = now()
    where id = v_license.id;

  insert into public.accounts (username, password_hash, hwid, license_id)
  values (lower(p_username), crypt(p_password, gen_salt('bf')), p_hwid, v_license.id);

  return query select true, 'ok';
end;
$$;

-- 4) Login: confere usuário + senha + HWID.
--    Se o HWID não bater com o salvo -> nega como "acesso não autorizado".
create or replace function public.login_account(
  p_username text,
  p_password text,
  p_hwid text
)
returns table (success boolean, reason text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_account public.accounts;
begin
  select * into v_account from public.accounts where username = lower(p_username);

  if v_account.id is null then
    return query select false, 'usuario_ou_senha_invalidos';
    return;
  end if;

  if v_account.password_hash <> crypt(p_password, v_account.password_hash) then
    return query select false, 'usuario_ou_senha_invalidos';
    return;
  end if;

  if v_account.hwid <> p_hwid then
    return query select false, 'acesso_nao_autorizado';
    return;
  end if;

  update public.accounts set last_login_at = now() where id = v_account.id;

  return query select true, 'ok';
end;
$$;

-- ============================================================================
-- Exemplo: como inserir keys para distribuir aos usuários
-- ============================================================================
-- insert into public.licenses (key_value) values ('AIM-8F2K-91XZ');
-- insert into public.licenses (key_value) values ('AIM-7Q3M-42LP');
