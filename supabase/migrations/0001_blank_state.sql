-- Blank State: kullanıcılar ve her kullanıcının tuval durumu.
-- Supabase SQL Editor'de bir kez çalıştırmak yeterli.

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

-- Tarayıcıdan doğrudan erişim kapalı: yalnızca sunucu (service role anahtarı) okur/yazar.
alter table public.users enable row level security;
alter table public.canvases enable row level security;
