-- Blank State veritabanı şeması.
-- Tablolara tarayıcıdan/anon anahtarla doğrudan erişim yok (RLS açık, politika yok).
-- Sunucu yalnızca aşağıdaki bs_* fonksiyonlarını çağırır; her fonksiyon önce sunucunun
-- gizli anahtarını (BLANK_STATE_DB_SECRET) doğrular. Böylece service_role anahtarı gerekmez.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.users (
  id            text primary key,
  email         text not null unique,
  name          text not null,
  password_hash text not null,
  created_at    timestamptz not null default now()
);

-- Tuvalin tamamı (sayfa, sürümler, öneriler, sohbet, tercihler) tek bir JSON belgesi.
create table if not exists public.canvases (
  user_id    text primary key references public.users(id) on delete cascade,
  state      jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.users enable row level security;
alter table public.canvases enable row level security;
revoke all on public.users, public.canvases from anon, authenticated;

-- Gizli anahtarın özeti (SHA-256) dışarıya açık olmayan bir şemada durur.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.app_config (key text primary key, value text not null);

create or replace function private.bs_check(p_secret text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_secret is null or not exists (
    select 1 from private.app_config
    where key = 'db_secret_sha256'
      and value = encode(extensions.digest(p_secret, 'sha256'), 'hex')
  ) then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
end $$;
revoke all on function private.bs_check(text) from public, anon, authenticated;

create or replace function public.bs_user_by_email(p_secret text, p_email text)
returns setof public.users language plpgsql security definer set search_path = '' as $$
begin
  perform private.bs_check(p_secret);
  return query select * from public.users where email = lower(trim(p_email));
end $$;

create or replace function public.bs_user_by_id(p_secret text, p_id text)
returns setof public.users language plpgsql security definer set search_path = '' as $$
begin
  perform private.bs_check(p_secret);
  return query select * from public.users where id = p_id;
end $$;

create or replace function public.bs_create_user(p_secret text, p_id text, p_email text, p_name text, p_password_hash text)
returns setof public.users language plpgsql security definer set search_path = '' as $$
begin
  perform private.bs_check(p_secret);
  return query insert into public.users (id, email, name, password_hash)
    values (p_id, lower(trim(p_email)), p_name, p_password_hash) returning *;
end $$;

create or replace function public.bs_get_canvas(p_secret text, p_user_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s jsonb;
begin
  perform private.bs_check(p_secret);
  select state into s from public.canvases where user_id = p_user_id;
  return s;
end $$;

create or replace function public.bs_save_canvas(p_secret text, p_user_id text, p_state jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.bs_check(p_secret);
  insert into public.canvases (user_id, state, updated_at) values (p_user_id, p_state, now())
  on conflict (user_id) do update set state = excluded.state, updated_at = excluded.updated_at;
end $$;

revoke all on function public.bs_user_by_email(text, text), public.bs_user_by_id(text, text),
  public.bs_create_user(text, text, text, text, text), public.bs_get_canvas(text, text),
  public.bs_save_canvas(text, text, jsonb) from public;
grant execute on function public.bs_user_by_email(text, text), public.bs_user_by_id(text, text),
  public.bs_create_user(text, text, text, text, text), public.bs_get_canvas(text, text),
  public.bs_save_canvas(text, text, jsonb) to anon, authenticated;

-- Kurulumdan sonra bir kez (değeri kendi gizli anahtarının SHA-256 özetiyle değiştir):
-- insert into private.app_config (key, value) values ('db_secret_sha256', '<sha256-hex>')
--   on conflict (key) do update set value = excluded.value;
