-- YFC schema for Supabase. Run in Supabase SQL Editor.
-- Then create a private Storage bucket named payment-proofs.
-- Never expose the service_role key in frontend code.

create extension if not exists pgcrypto;

create table if not exists public.yfc_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.yfc_settings (
  id integer primary key default 1 check (id = 1),
  whatsapp_url text,
  discord_url text,
  instagram_url text,
  support_email text,
  bank_instructions text,
  crypto_instructions text,
  sales_enabled boolean not null default true,
  tickets_enabled boolean not null default true,
  bots jsonb not null default '{"MUFU BOT":{"enabled":true},"YFC GRID BOT":{"enabled":true}}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.yfc_settings(id) values (1) on conflict (id) do nothing;

create table if not exists public.yfc_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  bot_name text not null check (bot_name in ('MUFU BOT','YFC GRID BOT')),
  details text,
  amount numeric(12,2),
  currency text not null default 'USD',
  status text not null default 'awaiting_quote' check (status in ('awaiting_quote','pending','payment_submitted','approved','rejected','fulfilled','cancelled')),
  proof_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.yfc_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.yfc_orders(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  method text not null,
  reference text not null,
  proof_path text,
  status text not null default 'pending' check (status in ('pending','verified','rejected')),
  created_at timestamptz not null default now()
);

create table if not exists public.yfc_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open','in_progress','closed')),
  created_at timestamptz not null default now()
);

create or replace function public.is_yfc_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from public.yfc_admins where user_id = auth.uid()); $$;
revoke all on function public.is_yfc_admin() from public;
grant execute on function public.is_yfc_admin() to authenticated;

alter table public.yfc_admins enable row level security;
alter table public.yfc_settings enable row level security;
alter table public.yfc_orders enable row level security;
alter table public.yfc_payments enable row level security;
alter table public.yfc_tickets enable row level security;

create policy "admins read admin list" on public.yfc_admins for select to authenticated using (public.is_yfc_admin());
create policy "public read storefront settings" on public.yfc_settings for select to anon, authenticated using (true);
create policy "admins manage settings" on public.yfc_settings for all to authenticated using (public.is_yfc_admin()) with check (public.is_yfc_admin());

create policy "customers read own orders and admins read all" on public.yfc_orders for select to authenticated using (auth.uid() = user_id or public.is_yfc_admin());
create policy "customers create own orders" on public.yfc_orders for insert to authenticated with check (auth.uid() = user_id);
create policy "admins update orders" on public.yfc_orders for update to authenticated using (public.is_yfc_admin()) with check (public.is_yfc_admin());

create policy "customers read own payments and admins read all" on public.yfc_payments for select to authenticated using (auth.uid() = user_id or public.is_yfc_admin());
create policy "customers submit own payment" on public.yfc_payments for insert to authenticated with check (auth.uid() = user_id);
create policy "admins update payments" on public.yfc_payments for update to authenticated using (public.is_yfc_admin()) with check (public.is_yfc_admin());

create policy "customers read own tickets and admins read all" on public.yfc_tickets for select to authenticated using (auth.uid() = user_id or public.is_yfc_admin());
create policy "customers create own tickets" on public.yfc_tickets for insert to authenticated with check (auth.uid() = user_id);
create policy "admins update tickets" on public.yfc_tickets for update to authenticated using (public.is_yfc_admin()) with check (public.is_yfc_admin());

-- Storage bucket: create it as PRIVATE in Supabase Storage UI, name: payment-proofs.
-- Storage policies restrict each customer to their own folder; admins may review all files.
create policy "customer upload own payment proof" on storage.objects for insert to authenticated
with check (bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "customer view own proof and admins view all" on storage.objects for select to authenticated
using (bucket_id = 'payment-proofs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_yfc_admin()));

-- IMPORTANT ADMIN BOOTSTRAP:
-- 1) Sign up through the website with the email you control.
-- 2) In Supabase SQL Editor, run the following with your actual account email:
-- insert into public.yfc_admins(user_id)
-- select id from auth.users where email = 'YOUR_ADMIN_EMAIL';
-- Do not add an admin email or password to frontend code.
