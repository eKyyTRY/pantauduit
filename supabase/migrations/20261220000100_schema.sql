-- PantauDuit - skema inti
-- Semua tabel milik pengguna memakai user_id -> auth.users(id) dengan ON DELETE CASCADE.
-- Uang: NUMERIC(16,2), harga per lembar: NUMERIC(16,2), lots: INTEGER, kuantitas aset: NUMERIC(18,6).

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Helper: updated_at otomatis
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profil & preferensi
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  avatar_url text,
  currency text not null default 'IDR' check (currency = 'IDR'),
  timezone text not null default 'Asia/Jakarta',
  locale text not null default 'id' check (locale = 'id'),
  hide_balances boolean not null default false,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Dompet & kategori
-- ---------------------------------------------------------------------------
create table if not exists public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  type text not null check (type in ('bank', 'ewallet', 'cash', 'marketplace', 'investment', 'other')),
  institution text,
  account_number_last4 text check (account_number_last4 is null or account_number_last4 ~ '^[0-9]{0,4}$'),
  initial_balance numeric(16,2) not null default 0,
  current_balance numeric(16,2) not null default 0,
  currency text not null default 'IDR' check (currency = 'IDR'),
  color text not null default '#10B981',
  icon text not null default 'wallet',
  is_default boolean not null default false,
  is_archived boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists wallets_user_archived_idx on public.wallets (user_id, is_archived);
create unique index if not exists wallets_one_default_per_user_idx
  on public.wallets (user_id) where is_default and not is_archived;

create trigger wallets_set_updated_at
before update on public.wallets
for each row execute function public.set_updated_at();

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  type text not null check (type in ('income', 'expense')),
  icon text not null default 'circle-ellipsis',
  color text not null default '#94A3B8',
  is_default boolean not null default false,
  is_archived boolean not null default false,
  sort_order integer not null default 0,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists categories_user_type_archived_idx on public.categories (user_id, type, is_archived);
create unique index if not exists categories_user_type_name_active_idx
  on public.categories (user_id, type, lower(btrim(name))) where not is_archived;

create trigger categories_set_updated_at
before update on public.categories
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Transaksi (sumber kebenaran arus kas)
-- ---------------------------------------------------------------------------
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('income', 'expense', 'transfer')),
  amount numeric(16,2) not null check (amount > 0),
  occurred_at timestamptz not null default now(),
  category_id uuid references public.categories(id) on delete restrict,
  wallet_id uuid not null references public.wallets(id) on delete restrict,
  to_wallet_id uuid references public.wallets(id) on delete restrict,
  description text not null default '' check (char_length(description) <= 500),
  payment_method text not null default 'other'
    check (payment_method in ('cash', 'debit', 'credit', 'bank_transfer', 'ewallet', 'qris', 'other')),
  receipt_path text,
  idempotency_key text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transactions_transfer_fields
    check (type <> 'transfer' or (to_wallet_id is not null and to_wallet_id <> wallet_id)),
  constraint transactions_category_required
    check (type = 'transfer' or category_id is not null),
  constraint transactions_transfer_no_category
    check (type <> 'transfer' or category_id is null)
);

create unique index if not exists transactions_user_idempotency_idx
  on public.transactions (user_id, idempotency_key) where idempotency_key is not null;
create index if not exists transactions_user_occurred_idx on public.transactions (user_id, occurred_at desc);
create index if not exists transactions_user_wallet_occurred_idx on public.transactions (user_id, wallet_id, occurred_at desc);
create index if not exists transactions_user_to_wallet_occurred_idx on public.transactions (user_id, to_wallet_id, occurred_at desc);
create index if not exists transactions_user_category_occurred_idx on public.transactions (user_id, category_id, occurred_at desc);
create index if not exists transactions_user_type_occurred_idx on public.transactions (user_id, type, occurred_at desc);

create trigger transactions_set_updated_at
before update on public.transactions
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Aset non-kas & valuasi (append-only)
-- ---------------------------------------------------------------------------
create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  category text not null check (category in ('gold', 'mutual_fund', 'bond', 'property', 'vehicle', 'other')),
  purchase_date date not null,
  purchase_price numeric(16,2) not null check (purchase_price >= 0),
  quantity numeric(18,6) not null default 1 check (quantity >= 0),
  unit text not null default 'unit',
  current_value numeric(16,2) check (current_value is null or current_value >= 0),
  valuation_source text not null default 'manual' check (valuation_source in ('manual', 'api')),
  valuation_updated_at timestamptz,
  notes text not null default '' check (char_length(notes) <= 500),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists assets_user_category_idx on public.assets (user_id, category);

create trigger assets_set_updated_at
before update on public.assets
for each row execute function public.set_updated_at();

create table if not exists public.asset_valuations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  asset_id uuid not null references public.assets(id) on delete cascade,
  value numeric(16,2) not null check (value >= 0),
  valued_at date not null,
  note text not null default '',
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists asset_valuations_asset_valued_idx
  on public.asset_valuations (asset_id, valued_at desc, created_at desc);
create index if not exists asset_valuations_user_idx on public.asset_valuations (user_id);

create or replace function public.sync_asset_latest_valuation()
returns trigger
language plpgsql
as $$
declare
  v_value numeric(16,2);
begin
  select v.value into v_value
  from public.asset_valuations v
  where v.asset_id = new.asset_id
  order by v.valued_at desc, v.created_at desc
  limit 1;

  if v_value is not null then
    update public.assets
    set current_value = v_value,
        valuation_updated_at = now(),
        valuation_source = 'manual'
    where id = new.asset_id;
  end if;
  return new;
end;
$$;

create trigger asset_valuations_sync_asset
after insert on public.asset_valuations
for each row execute function public.sync_asset_latest_valuation();

-- ---------------------------------------------------------------------------
-- Target tabungan & kontribusi
-- ---------------------------------------------------------------------------
create table if not exists public.saving_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  target_amount numeric(16,2) not null check (target_amount > 0),
  deadline date not null,
  start_date date not null default current_date,
  status text not null default 'active' check (status in ('active', 'achieved', 'archived')),
  icon text not null default 'piggy-bank',
  color text not null default '#10B981',
  notes text not null default '' check (char_length(notes) <= 500),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint saving_goals_deadline_after_start check (deadline >= start_date)
);

create index if not exists saving_goals_user_status_idx on public.saving_goals (user_id, status);

create trigger saving_goals_set_updated_at
before update on public.saving_goals
for each row execute function public.set_updated_at();

create table if not exists public.goal_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.saving_goals(id) on delete cascade,
  amount numeric(16,2) not null check (amount > 0),
  contributed_at date not null default current_date,
  note text not null default '',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists goal_contributions_goal_contributed_idx
  on public.goal_contributions (goal_id, contributed_at desc);
create index if not exists goal_contributions_user_idx on public.goal_contributions (user_id);

create trigger goal_contributions_set_updated_at
before update on public.goal_contributions
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Data pasar global (read-only untuk client, tulis lewat service role/cron)
-- ---------------------------------------------------------------------------
create table if not exists public.stocks (
  symbol text primary key check (symbol ~ '^[A-Z]{2,6}$'),
  name text not null default '',
  exchange text not null default 'IDX',
  sector text not null default '',
  currency text not null default 'IDR' check (currency = 'IDR'),
  logo_url text,
  last_price numeric(16,2) check (last_price is null or last_price >= 0),
  previous_close numeric(16,2) check (previous_close is null or previous_close >= 0),
  last_price_at timestamptz,
  price_source text not null default 'mock' check (price_source in ('mock', 'provider')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger stocks_set_updated_at
before update on public.stocks
for each row execute function public.set_updated_at();

create table if not exists public.stock_price_history (
  id uuid primary key default gen_random_uuid(),
  symbol text not null references public.stocks(symbol) on delete cascade,
  trade_date date not null,
  open numeric(16,2) check (open is null or open >= 0),
  high numeric(16,2) check (high is null or high >= 0),
  low numeric(16,2) check (low is null or low >= 0),
  close numeric(16,2) not null check (close >= 0),
  volume bigint not null default 0 check (volume >= 0),
  source text not null default 'mock' check (source in ('mock', 'provider')),
  fetched_at timestamptz not null default now(),
  unique (symbol, trade_date)
);

create index if not exists stock_price_history_symbol_date_idx
  on public.stock_price_history (symbol, trade_date desc);

-- ---------------------------------------------------------------------------
-- Portofolio saham
-- ---------------------------------------------------------------------------
create table if not exists public.portfolio_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null references public.stocks(symbol) on delete restrict,
  type text not null check (type in ('buy', 'sell')),
  lots integer not null check (lots > 0),
  price_per_share numeric(16,2) not null check (price_per_share >= 0),
  fee numeric(16,2) not null default 0 check (fee >= 0),
  transaction_date date not null,
  note text not null default '',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists portfolio_transactions_user_symbol_date_idx
  on public.portfolio_transactions (user_id, symbol, transaction_date, created_at);

create trigger portfolio_transactions_set_updated_at
before update on public.portfolio_transactions
for each row execute function public.set_updated_at();

create table if not exists public.watchlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null references public.stocks(symbol) on delete cascade,
  note text not null default '',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, symbol)
);

create index if not exists watchlist_user_idx on public.watchlist (user_id);

create trigger watchlist_set_updated_at
before update on public.watchlist
for each row execute function public.set_updated_at();

create table if not exists public.dividends (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null references public.stocks(symbol) on delete restrict,
  amount numeric(16,2) not null check (amount > 0),
  payment_date date not null,
  note text not null default '',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists dividends_user_symbol_date_idx
  on public.dividends (user_id, symbol, payment_date desc);

create trigger dividends_set_updated_at
before update on public.dividends
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Snapshot harian
-- ---------------------------------------------------------------------------
create table if not exists public.net_worth_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  snapshot_date date not null,
  wallets_total numeric(16,2) not null default 0,
  assets_total numeric(16,2) not null default 0,
  investments_total numeric(16,2) not null default 0,
  net_worth numeric(16,2) not null default 0,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, snapshot_date)
);

create index if not exists net_worth_snapshots_user_date_idx
  on public.net_worth_snapshots (user_id, snapshot_date desc);

create table if not exists public.portfolio_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  snapshot_date date not null,
  market_value numeric(16,2) not null default 0,
  cost_basis numeric(16,2) not null default 0,
  unrealized_pl numeric(16,2) not null default 0,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, snapshot_date)
);

create index if not exists portfolio_snapshots_user_date_idx
  on public.portfolio_snapshots (user_id, snapshot_date desc);

-- ---------------------------------------------------------------------------
-- AI Assistant
-- ---------------------------------------------------------------------------
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Percakapan baru' check (char_length(title) <= 120),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ai_conversations_user_updated_idx
  on public.ai_conversations (user_id, updated_at desc);

create trigger ai_conversations_set_updated_at
before update on public.ai_conversations
for each row execute function public.set_updated_at();

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  tool_calls jsonb,
  tokens_in integer check (tokens_in is null or tokens_in >= 0),
  tokens_out integer check (tokens_out is null or tokens_out >= 0),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists ai_messages_conversation_created_idx
  on public.ai_messages (conversation_id, created_at);
create index if not exists ai_messages_user_created_idx on public.ai_messages (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Kunci cooldown refresh harga manual (1x/60 detik per pengguna)
-- ---------------------------------------------------------------------------
create table if not exists public.market_refresh_locks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_refresh_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- View portofolio: lots, average cost, unrealized/realized P/L, dividen
-- Average cost memakai metode moving average termasuk fee beli.
-- security_invoker = true agar RLS tabel dasar tetap berlaku.
-- ---------------------------------------------------------------------------
create or replace view public.portfolio_holdings
with (security_invoker = true)
as
with recursive ordered_tx as (
  select
    pt.id,
    pt.user_id,
    pt.symbol,
    pt.type,
    pt.lots,
    pt.price_per_share,
    pt.fee,
    pt.transaction_date,
    pt.created_at,
    row_number() over (
      partition by pt.user_id, pt.symbol
      order by pt.transaction_date asc, pt.created_at asc, pt.id asc
    ) as rn
  from public.portfolio_transactions pt
),
walk as (
  select
    o.user_id,
    o.symbol,
    o.rn,
    case when o.type = 'buy' then o.lots else -o.lots end as lots,
    case
      when o.type = 'buy' then o.lots * 100 * o.price_per_share + o.fee
      else 0::numeric
    end as cost_basis,
    case
      when o.type = 'sell' then o.lots * 100 * o.price_per_share - o.fee
      else 0::numeric
    end as realized_pl
  from ordered_tx o
  where o.rn = 1
  union all
  select
    o.user_id,
    o.symbol,
    o.rn,
    case when o.type = 'buy' then w.lots + o.lots else w.lots - o.lots end,
    case
      when o.type = 'buy' then w.cost_basis + o.lots * 100 * o.price_per_share + o.fee
      else w.cost_basis - (case when w.lots > 0 then w.cost_basis * o.lots / w.lots else 0 end)
    end,
    case
      when o.type = 'buy' then w.realized_pl
      else w.realized_pl + o.lots * 100 * o.price_per_share - o.fee
        - (case when w.lots > 0 then w.cost_basis * o.lots / w.lots else 0 end)
    end
  from walk w
  join ordered_tx o
    on o.user_id = w.user_id
   and o.symbol = w.symbol
   and o.rn = w.rn + 1
),
final_walk as (
  select distinct on (w.user_id, w.symbol)
    w.user_id,
    w.symbol,
    w.lots,
    w.cost_basis,
    w.realized_pl
  from walk w
  order by w.user_id, w.symbol, w.rn desc
),
priced as (
  select
    f.user_id,
    f.symbol,
    f.lots,
    f.cost_basis,
    f.realized_pl,
    coalesce(
      s.last_price,
      s.previous_close,
      case when f.lots > 0 then f.cost_basis / (f.lots * 100) else 0 end
    ) as effective_price
  from final_walk f
  join public.stocks s on s.symbol = f.symbol
  where f.lots > 0
)
select
  p.user_id,
  p.symbol,
  s.name,
  p.lots,
  round(p.cost_basis / (p.lots * 100), 2) as avg_cost_per_share,
  round(p.cost_basis, 2) as cost_basis,
  round(p.effective_price, 2) as last_price,
  round(p.lots * 100 * p.effective_price, 2) as market_value,
  round(p.lots * 100 * p.effective_price - p.cost_basis, 2) as unrealized_pl,
  case
    when p.cost_basis > 0
      then round((p.lots * 100 * p.effective_price - p.cost_basis) / p.cost_basis * 100, 4)
    else 0
  end as unrealized_pl_pct,
  round(p.realized_pl, 2) as realized_pl,
  coalesce((
    select sum(d.amount)
    from public.dividends d
    where d.user_id = p.user_id and d.symbol = p.symbol
  ), 0)::numeric(16,2) as dividends_total
from priced p
join public.stocks s on s.symbol = p.symbol;

-- ---------------------------------------------------------------------------
-- Trigger pengguna baru: profil + 16 kategori bawaan
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      'Pengguna Baru'
    ),
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (id) do nothing;

  insert into public.categories (user_id, name, type, icon, color, is_default, sort_order)
  values
    (new.id, 'Gaji', 'income', 'wallet', '#10B981', true, 0),
    (new.id, 'Freelance', 'income', 'laptop', '#3B82F6', true, 1),
    (new.id, 'Bisnis', 'income', 'store', '#8B5CF6', true, 2),
    (new.id, 'Penjualan', 'income', 'tag', '#06B6D4', true, 3),
    (new.id, 'Investasi', 'income', 'trending-up', '#84CC16', true, 4),
    (new.id, 'Bonus', 'income', 'gift', '#F59E0B', true, 5),
    (new.id, 'Pemasukan Lainnya', 'income', 'plus-circle', '#94A3B8', true, 6),
    (new.id, 'Makanan & Minuman', 'expense', 'utensils', '#F59E0B', true, 0),
    (new.id, 'Transportasi', 'expense', 'bus', '#3B82F6', true, 1),
    (new.id, 'Pendidikan', 'expense', 'graduation-cap', '#8B5CF6', true, 2),
    (new.id, 'Kebutuhan Rumah Tangga', 'expense', 'home', '#10B981', true, 3),
    (new.id, 'Tagihan', 'expense', 'receipt', '#F43F5E', true, 4),
    (new.id, 'Hiburan', 'expense', 'clapperboard', '#06B6D4', true, 5),
    (new.id, 'Kesehatan', 'expense', 'heart-pulse', '#84CC16', true, 6),
    (new.id, 'Belanja', 'expense', 'shopping-bag', '#FB923C', true, 7),
    (new.id, 'Pengeluaran Lainnya', 'expense', 'circle-ellipsis', '#94A3B8', true, 8)
  on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
