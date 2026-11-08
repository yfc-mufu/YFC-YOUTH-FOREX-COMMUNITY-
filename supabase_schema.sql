
-- =========================================================
-- YFC WEBSITE V2 - DATABASE MIGRATION
-- Extends the existing YFC Supabase schema.
-- Does not delete existing orders, payments or tickets.
-- =========================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------
-- 1. CUSTOMER PROFILES
-- ---------------------------------------------------------

create table if not exists public.yfc_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null default '',
  last_name text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.yfc_profiles enable row level security;

drop policy if exists "customers read own profile" on public.yfc_profiles;
drop policy if exists "customers create own profile" on public.yfc_profiles;
drop policy if exists "customers update own profile" on public.yfc_profiles;
drop policy if exists "admins read all profiles" on public.yfc_profiles;
drop policy if exists "admins update profiles" on public.yfc_profiles;

create policy "customers read own profile"
on public.yfc_profiles for select to authenticated
using (auth.uid() = user_id);

create policy "customers create own profile"
on public.yfc_profiles for insert to authenticated
with check (auth.uid() = user_id);

create policy "customers update own profile"
on public.yfc_profiles for update to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "admins read all profiles"
on public.yfc_profiles for select to authenticated
using (public.is_yfc_admin());

create policy "admins update profiles"
on public.yfc_profiles for update to authenticated
using (public.is_yfc_admin())
with check (public.is_yfc_admin());

grant select, insert, update on public.yfc_profiles to authenticated;

-- Automatically create a profile when a new user signs up.

create or replace function public.yfc_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  full_name text;
begin
  full_name := coalesce(new.raw_user_meta_data->>'full_name', '');

  insert into public.yfc_profiles (
    user_id,
    first_name,
    last_name,
    avatar_url
  )
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data->>'first_name', ''),
      split_part(full_name, ' ', 1),
      ''
    ),
    coalesce(
      nullif(new.raw_user_meta_data->>'last_name', ''),
      nullif(trim(regexp_replace(full_name, '^\S+\s*', '')), ''),
      ''
    ),
    nullif(new.raw_user_meta_data->>'avatar_url', '')
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists yfc_on_auth_user_created on auth.users;

create trigger yfc_on_auth_user_created
after insert on auth.users
for each row execute function public.yfc_handle_new_user();

-- Create profiles for users who already exist.

insert into public.yfc_profiles (
  user_id, first_name, last_name
)
select
  u.id,
  coalesce(
    nullif(u.raw_user_meta_data->>'first_name', ''),
    split_part(coalesce(u.raw_user_meta_data->>'full_name', ''), ' ', 1),
    ''
  ),
  coalesce(
    nullif(u.raw_user_meta_data->>'last_name', ''),
    nullif(
      trim(regexp_replace(
        coalesce(u.raw_user_meta_data->>'full_name', ''),
        '^\S+\s*',
        ''
      )),
      ''
    ),
    ''
  )
from auth.users u
on conflict (user_id) do nothing;


-- ---------------------------------------------------------
-- 2. BOT CATALOGUE / ADMIN CMS
-- ---------------------------------------------------------

create table if not exists public.yfc_bots (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  short_description text,
  description text,
  strategy text,
  features text[] not null default '{}',
  platforms text[] not null default '{}',
  account_requirements text,
  broker_requirements text,
  risk_disclaimer text,
  price numeric(12,2),
  currency text not null default 'USD',
  published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.yfc_bots enable row level security;

drop policy if exists "public read published bots" on public.yfc_bots;
drop policy if exists "admins manage bots" on public.yfc_bots;

create policy "public read published bots"
on public.yfc_bots for select to anon, authenticated
using (published = true);

create policy "admins manage bots"
on public.yfc_bots for all to authenticated
using (public.is_yfc_admin())
with check (public.is_yfc_admin());

grant select on public.yfc_bots to anon, authenticated;
grant insert, update, delete on public.yfc_bots to authenticated;


-- ---------------------------------------------------------
-- 3. BOT VIDEOS, TUTORIALS AND BACKTESTING MEDIA
-- ---------------------------------------------------------

create table if not exists public.yfc_bot_media (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references public.yfc_bots(id) on delete cascade,
  media_type text not null check (
    media_type in (
      'tutorial_video',
      'setup_guide',
      'backtest_image',
      'backtest_pdf',
      'other'
    )
  ),
  title text not null,
  description text,
  media_url text,
  storage_path text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.yfc_bot_media enable row level security;

drop policy if exists "public read published bot media" on public.yfc_bot_media;
drop policy if exists "admins manage bot media" on public.yfc_bot_media;

create policy "public read published bot media"
on public.yfc_bot_media for select to anon, authenticated
using (
  exists (
    select 1 from public.yfc_bots b
    where b.id = bot_id and b.published = true
  )
);

create policy "admins manage bot media"
on public.yfc_bot_media for all to authenticated
using (public.is_yfc_admin())
with check (public.is_yfc_admin());

grant select on public.yfc_bot_media to anon, authenticated;
grant insert, update, delete on public.yfc_bot_media to authenticated;


-- ---------------------------------------------------------
-- 4. ALLOW ORDERS FOR DYNAMIC BOT NAMES
-- Existing order records are preserved.
-- ---------------------------------------------------------

alter table public.yfc_orders
  drop constraint if exists yfc_orders_bot_name_check;

alter table public.yfc_orders
  add column if not exists bot_id uuid
  references public.yfc_bots(id) on delete set null;


-- ---------------------------------------------------------
-- 5. PRIVATE PAYMENT INSTRUCTIONS
-- Copy existing instructions into an admin-only table.
-- ---------------------------------------------------------

create table if not exists public.yfc_private_settings (
  id integer primary key default 1 check (id = 1),
  bank_instructions text,
  crypto_instructions text,
  updated_at timestamptz not null default now()
);

insert into public.yfc_private_settings (
  id, bank_instructions, crypto_instructions
)
select
  id, bank_instructions, crypto_instructions
from public.yfc_settings
where id = 1
on conflict (id) do nothing;

alter table public.yfc_private_settings enable row level security;

drop policy if exists "admins manage private settings"
on public.yfc_private_settings;

create policy "admins manage private settings"
on public.yfc_private_settings for all to authenticated
using (public.is_yfc_admin())
with check (public.is_yfc_admin());

grant select, insert, update, delete
on public.yfc_private_settings to authenticated;


-- ---------------------------------------------------------
-- 6. PUBLIC SETTINGS VIEW
-- Excludes bank and crypto payment instructions.
-- ---------------------------------------------------------

drop policy if exists "public read storefront settings"
on public.yfc_settings;

-- Existing admin management policy remains in place.

create or replace view public.yfc_public_settings as
select
  id,
  whatsapp_url,
  discord_url,
  instagram_url,
  support_email,
  sales_enabled,
  tickets_enabled,
  bots,
  updated_at
from public.yfc_settings;

grant select on public.yfc_public_settings to anon, authenticated;


-- ---------------------------------------------------------
-- 7. PUBLIC BOT MEDIA STORAGE
-- Separate from the private payment-proofs bucket.
-- ---------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('yfc-bot-media', 'yfc-bot-media', true)
on conflict (id) do nothing;

drop policy if exists "public view YFC bot media"
on storage.objects;

drop policy if exists "admins upload YFC bot media"
on storage.objects;

drop policy if exists "admins update YFC bot media"
on storage.objects;

drop policy if exists "admins delete YFC bot media"
on storage.objects;

create policy "public view YFC bot media"
on storage.objects for select to anon, authenticated
using (bucket_id = 'yfc-bot-media');

create policy "admins upload YFC bot media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'yfc-bot-media'
  and public.is_yfc_admin()
);

create policy "admins update YFC bot media"
on storage.objects for update to authenticated
using (
  bucket_id = 'yfc-bot-media'
  and public.is_yfc_admin()
)
with check (
  bucket_id = 'yfc-bot-media'
  and public.is_yfc_admin()
);

create policy "admins delete YFC bot media"
on storage.objects for delete to authenticated
using (
  bucket_id = 'yfc-bot-media'
  and public.is_yfc_admin()
);

-- =========================================================
-- END OF YFC V2 MIGRATION
-- =========================================================
