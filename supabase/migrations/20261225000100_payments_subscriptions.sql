-- PantauDuit - pesanan pembayaran Duitku dan langganan pengguna
-- Semua penulisan dilakukan lewat service role di route handler (create & webhook).
-- Pengguna hanya dapat membaca pesanan dan langganannya sendiri.

create table if not exists public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  merchant_order_id text not null unique,
  plan_code text not null check (plan_code in ('catat', 'pantau', 'bareng')),
  billing_cycle text not null check (billing_cycle in ('monthly', 'yearly')),
  amount integer not null check (amount > 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'expired', 'canceled')),
  duitku_reference text,
  payment_code text,
  result_code text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payment_orders_user_id_idx on public.payment_orders (user_id);
create index if not exists payment_orders_status_idx on public.payment_orders (status);

drop trigger if exists payment_orders_set_updated_at on public.payment_orders;
create trigger payment_orders_set_updated_at
  before update on public.payment_orders
  for each row execute function public.set_updated_at();

alter table public.payment_orders enable row level security;

drop policy if exists "payment_orders_select_own" on public.payment_orders;
create policy "payment_orders_select_own" on public.payment_orders
  for select to authenticated using (auth.uid() = user_id);

create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan_code text not null default 'free' check (plan_code in ('free', 'catat', 'pantau', 'bareng')),
  billing_cycle text check (billing_cycle in ('monthly', 'yearly')),
  status text not null default 'active' check (status in ('active', 'canceled', 'expired')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  last_order_id text references public.payment_orders(merchant_order_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists subscriptions_set_updated_at on public.subscriptions;
create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

alter table public.subscriptions enable row level security;

drop policy if exists "subscriptions_select_own" on public.subscriptions;
create policy "subscriptions_select_own" on public.subscriptions
  for select to authenticated using (auth.uid() = user_id);
