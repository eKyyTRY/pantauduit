-- Jalankan sekali di Supabase SQL Editor (gabungan migrasi 007 + 008 + 009)

-- PantauDuit - anggaran, pengingat, dan integrasi Telegram
-- Semua tabel milik pengguna dilindungi RLS. Tautan Telegram hanya ditulis
-- oleh service role lewat webhook setelah kode penautan diverifikasi.

-- ---------------------------------------------------------------------------
-- Anggaran bulanan per kategori (category_id null = total pengeluaran)
-- ---------------------------------------------------------------------------
-- bagian anggaran/pengingat/telegram
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid references public.categories(id) on delete cascade,
  amount numeric(16,2) not null check (amount > 0),
  warn_pct integer not null default 80 check (warn_pct between 1 and 100),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists budgets_user_total_unique_idx
  on public.budgets (user_id) where category_id is null;
create unique index if not exists budgets_user_category_unique_idx
  on public.budgets (user_id, category_id) where category_id is not null;
create index if not exists budgets_user_idx on public.budgets (user_id);

drop trigger if exists budgets_set_updated_at on public.budgets;
create trigger budgets_set_updated_at
before update on public.budgets
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Pengingat tagihan / jatuh tempo
-- ---------------------------------------------------------------------------
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  amount numeric(16,2) check (amount is null or amount > 0),
  due_date date not null,
  repeat text not null default 'none' check (repeat in ('none', 'monthly', 'weekly')),
  remind_before_days integer not null default 1 check (remind_before_days between 0 and 30),
  is_active boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reminders_user_due_idx on public.reminders (user_id, due_date);
create index if not exists reminders_active_idx on public.reminders (is_active, due_date);

drop trigger if exists reminders_set_updated_at on public.reminders;
create trigger reminders_set_updated_at
before update on public.reminders
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Penautan akun Telegram
-- ---------------------------------------------------------------------------
create table if not exists public.telegram_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  chat_id bigint not null unique,
  username text,
  linked_at timestamptz not null default now()
);

create table if not exists public.telegram_link_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z0-9]{6,16}$'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists telegram_link_codes_code_idx on public.telegram_link_codes (code);

-- ---------------------------------------------------------------------------
-- Log pengiriman notifikasi untuk mencegah pesan ganda
-- ---------------------------------------------------------------------------
create table if not exists public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reminder_id uuid references public.reminders(id) on delete cascade,
  channel text not null default 'telegram' check (channel in ('telegram')),
  sent_for_date date not null,
  created_at timestamptz not null default now(),
  unique (reminder_id, channel, sent_for_date)
);

create index if not exists notification_logs_user_idx on public.notification_logs (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.budgets enable row level security;
alter table public.reminders enable row level security;
alter table public.telegram_links enable row level security;
alter table public.telegram_link_codes enable row level security;
alter table public.notification_logs enable row level security;

do $$
declare
  t text;
  tables text[] := array['budgets', 'reminders', 'telegram_link_codes', 'notification_logs'];
begin
  foreach t in array tables loop
    execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (auth.uid() = user_id)',
      t || '_select_own', t
    );
    execute format('drop policy if exists %I on public.%I', t || '_insert_own', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (auth.uid() = user_id)',
      t || '_insert_own', t
    );
    execute format('drop policy if exists %I on public.%I', t || '_update_own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t || '_update_own', t
    );
    execute format('drop policy if exists %I on public.%I', t || '_delete_own', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (auth.uid() = user_id)',
      t || '_delete_own', t
    );
  end loop;
end;
$$;

-- Telegram link hanya boleh dibaca/dihapus pemilik; penulisan lewat service role.
drop policy if exists "telegram_links_select_own" on public.telegram_links;
create policy "telegram_links_select_own" on public.telegram_links
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "telegram_links_delete_own" on public.telegram_links;
create policy "telegram_links_delete_own" on public.telegram_links
  for delete to authenticated using (auth.uid() = user_id);

-- notification_logs hanya ditulis cron/service role; pengguna cukup bisa membaca miliknya.
drop policy if exists "notification_logs_insert_own" on public.notification_logs;
drop policy if exists "notification_logs_update_own" on public.notification_logs;
drop policy if exists "notification_logs_delete_own" on public.notification_logs;

grant select, insert, update, delete on public.budgets to authenticated;
grant select, insert, update, delete on public.reminders to authenticated;
grant select, delete on public.telegram_links to authenticated;
grant select, insert, update, delete on public.telegram_link_codes to authenticated;
grant select on public.notification_logs to authenticated;
revoke all on public.notification_logs from anon;
revoke all on public.telegram_links from anon;
grant all on public.budgets, public.reminders, public.telegram_links, public.telegram_link_codes, public.notification_logs to service_role;

-- ---------------------------------------------------------------------------
-- clear_demo_data: ikut bersihkan anggaran & pengingat contoh
-- ---------------------------------------------------------------------------
create or replace function public.clear_demo_data()
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer := 0;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  delete from public.notification_logs where user_id = v_uid;
  delete from public.reminders where user_id = v_uid and is_demo;
  delete from public.budgets where user_id = v_uid and is_demo;
  delete from public.ai_messages where user_id = v_uid and is_demo;
  delete from public.ai_conversations where user_id = v_uid and is_demo;
  delete from public.goal_contributions where user_id = v_uid and is_demo;
  delete from public.saving_goals where user_id = v_uid and is_demo;
  delete from public.portfolio_transactions where user_id = v_uid and is_demo;
  delete from public.watchlist where user_id = v_uid and is_demo;
  delete from public.dividends where user_id = v_uid and is_demo;
  delete from public.asset_valuations where user_id = v_uid and is_demo;
  delete from public.assets where user_id = v_uid and is_demo;
  delete from public.transactions where user_id = v_uid and is_demo;
  delete from public.categories where user_id = v_uid and is_demo;
  delete from public.wallets where user_id = v_uid and is_demo;
  delete from public.net_worth_snapshots where user_id = v_uid and is_demo;
  delete from public.portfolio_snapshots where user_id = v_uid and is_demo;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.clear_demo_data() from public, anon;
grant execute on function public.clear_demo_data() to authenticated, service_role;


-- ---------------------------------------------------------------------------
-- PERBAIKAN POLICY STORAGE (avatars & receipts)
-- ---------------------------------------------------------------------------
-- Perbaikan policy Storage: storage.foldername(name) hanya mengembalikan
-- daftar folder (tanpa nama file), sehingga path avatars/{user_id}/{file}
-- dan receipts/{user_id}/{folder}/{file} hanya punya 1 dan 2 elemen folder.

drop policy if exists "receipts_select_own" on storage.objects;
create policy "receipts_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "receipts_insert_own" on storage.objects;
create policy "receipts_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "receipts_update_own" on storage.objects;
create policy "receipts_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "receipts_delete_own" on storage.objects;
create policy "receipts_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_select_own" on storage.objects;
create policy "avatars_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_insert_own" on storage.objects;
create policy "avatars_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_update_own" on storage.objects;
create policy "avatars_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_delete_own" on storage.objects;
create policy "avatars_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- 009: periode anggaran dan jam pengingat
-- ---------------------------------------------------------------------------
alter table public.budgets
  add column if not exists period text not null default 'monthly';
alter table public.budgets drop constraint if exists budgets_period_check;
alter table public.budgets
  add constraint budgets_period_check check (period in ('daily', 'weekly', 'monthly'));
drop index if exists public.budgets_user_total_unique_idx;
drop index if exists public.budgets_user_category_unique_idx;
create unique index if not exists budgets_user_total_period_unique_idx
  on public.budgets (user_id, period) where category_id is null;
create unique index if not exists budgets_user_category_period_unique_idx
  on public.budgets (user_id, category_id, period) where category_id is not null;

alter table public.reminders drop constraint if exists reminders_repeat_check;
alter table public.reminders
  add constraint reminders_repeat_check check (repeat in ('none', 'monthly', 'weekly', 'daily'));
alter table public.reminders add column if not exists remind_time text;
alter table public.reminders drop constraint if exists reminders_remind_time_check;
alter table public.reminders
  add constraint reminders_remind_time_check
  check (remind_time is null or remind_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

-- ---------------------------------------------------------------------------
-- 010: nomor telepon profil dan preferensi mata uang negara
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists phone text;
alter table public.profiles drop constraint if exists profiles_phone_check;
alter table public.profiles
  add constraint profiles_phone_check
  check (
    phone is null
    or phone = ''
    or (
      char_length(btrim(phone)) between 8 and 20
      and phone ~ '^\+?[0-9\s().-]+$'
    )
  );
alter table public.profiles drop constraint if exists profiles_currency_check;
alter table public.profiles
  add constraint profiles_currency_check
  check (currency in ('IDR', 'MYR', 'SGD', 'USD', 'JPY', 'CNY', 'EUR', 'SAR'));

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, avatar_url, phone)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      'Pengguna Baru'
    ),
    nullif(new.raw_user_meta_data ->> 'avatar_url', ''),
    nullif(btrim(new.raw_user_meta_data ->> 'phone'), '')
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

-- ---------------------------------------------------------------------------
-- 011: preferensi bahasa pengguna
-- ---------------------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_locale_check;
alter table public.profiles
  add constraint profiles_locale_check
  check (locale in ('id', 'ms', 'en', 'ja', 'zh', 'de', 'ar'));
-- ---------------------------------------------------------------------------
-- 012: dompet sumber/dana untuk transaksi portofolio saham
-- ---------------------------------------------------------------------------
alter table public.portfolio_transactions
  add column if not exists wallet_id uuid references public.wallets(id) on delete set null;

create index if not exists portfolio_transactions_wallet_idx
  on public.portfolio_transactions (wallet_id) where wallet_id is not null;

-- Rekonsiliasi saldo dompet juga memperhitungkan transaksi saham.
create or replace function public.reconcile_wallet_balances(p_wallet_id uuid default null)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer := 0;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  update public.wallets w
  set current_balance =
        w.initial_balance
        + coalesce((
          select sum(t.amount) from public.transactions t
          where t.user_id = v_uid and t.wallet_id = w.id and t.type = 'income'
        ), 0)
        - coalesce((
          select sum(t.amount) from public.transactions t
          where t.user_id = v_uid and t.wallet_id = w.id and t.type in ('expense', 'transfer')
        ), 0)
        + coalesce((
          select sum(t.amount) from public.transactions t
          where t.user_id = v_uid and t.to_wallet_id = w.id and t.type = 'transfer'
        ), 0)
        + coalesce((
          select sum(
            case
              when p.type = 'buy' then -(p.lots * 100 * p.price_per_share + coalesce(p.fee, 0))
              else (p.lots * 100 * p.price_per_share - coalesce(p.fee, 0))
            end
          )
          from public.portfolio_transactions p
          where p.user_id = v_uid and p.wallet_id = w.id
        ), 0),
      updated_at = now()
  where w.user_id = v_uid
    and (p_wallet_id is null or w.id = p_wallet_id);

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.reconcile_wallet_balances(uuid) from public, anon;
grant execute on function public.reconcile_wallet_balances(uuid) to authenticated, service_role;

create or replace function public.save_wallet(
  p_id uuid,
  p_name text,
  p_type text,
  p_institution text default null,
  p_account_number_last4 text default null,
  p_initial_balance numeric default 0,
  p_color text default '#10B981',
  p_icon text default 'wallet',
  p_is_demo boolean default false
)
returns public.wallets
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_wallet public.wallets;
  v_name text := btrim(coalesce(p_name, ''));
  v_institution text := nullif(btrim(coalesce(p_institution, '')), '');
  v_last4 text := nullif(btrim(coalesce(p_account_number_last4, '')), '');
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'NAMA_DOMPET_TIDAK_VALID';
  end if;
  if p_type is null or p_type not in ('bank', 'ewallet', 'cash', 'marketplace', 'investment', 'other') then
    raise exception 'TIPE_DOMPET_TIDAK_VALID';
  end if;
  if p_initial_balance is null or p_initial_balance < 0 then
    raise exception 'SALDO_AWAL_TIDAK_VALID';
  end if;
  if v_last4 is not null and v_last4 !~ '^[0-9]{4}$' then
    raise exception 'NOMOR_REKENING_TIDAK_VALID';
  end if;
  if exists (
    select 1 from public.wallets w
    where w.user_id = v_uid
      and not w.is_archived
      and lower(btrim(w.name)) = lower(v_name)
      and (p_id is null or w.id <> p_id)
  ) then
    raise exception 'NAMA_DOMPET_SUDAH_DIPAKAI';
  end if;

  if p_id is null then
    insert into public.wallets (
      user_id, name, type, institution, account_number_last4,
      initial_balance, current_balance, color, icon, is_default, is_demo
    )
    values (
      v_uid, v_name, p_type, v_institution, v_last4,
      round(p_initial_balance, 2), round(p_initial_balance, 2),
      coalesce(p_color, '#10B981'), coalesce(p_icon, 'wallet'),
      not exists (select 1 from public.wallets w where w.user_id = v_uid and not w.is_archived),
      coalesce(p_is_demo, false)
    )
    returning * into v_wallet;
  else
    update public.wallets
    set name = v_name,
        type = p_type,
        institution = v_institution,
        account_number_last4 = v_last4,
        initial_balance = round(p_initial_balance, 2),
        color = coalesce(p_color, '#10B981'),
        icon = coalesce(p_icon, 'wallet')
    where id = p_id and user_id = v_uid
    returning * into v_wallet;
    if not found then
      raise exception 'DOMPET_TIDAK_DITEMUKAN';
    end if;

    update public.wallets w
    set current_balance =
          w.initial_balance
          + coalesce((
            select sum(t.amount) from public.transactions t
            where t.user_id = v_uid and t.wallet_id = w.id and t.type = 'income'
          ), 0)
          - coalesce((
            select sum(t.amount) from public.transactions t
            where t.user_id = v_uid and t.wallet_id = w.id and t.type in ('expense', 'transfer')
          ), 0)
          + coalesce((
            select sum(t.amount) from public.transactions t
            where t.user_id = v_uid and t.to_wallet_id = w.id and t.type = 'transfer'
          ), 0)
          + coalesce((
            select sum(
              case
                when p.type = 'buy' then -(p.lots * 100 * p.price_per_share + coalesce(p.fee, 0))
                else (p.lots * 100 * p.price_per_share - coalesce(p.fee, 0))
              end
            )
            from public.portfolio_transactions p
            where p.user_id = v_uid and p.wallet_id = w.id
          ), 0)
    where w.id = p_id and w.user_id = v_uid
    returning * into v_wallet;
  end if;

  return v_wallet;
end;
$$;

revoke execute on function public.save_wallet(uuid, text, text, text, text, numeric, text, text, boolean) from public, anon;
grant execute on function public.save_wallet(uuid, text, text, text, text, numeric, text, text, boolean) to authenticated, service_role;

drop function if exists public.record_portfolio_transaction(text, text, integer, numeric, numeric, date, text, boolean);
drop function if exists public.update_portfolio_transaction(uuid, text, text, integer, numeric, numeric, date, text);

create or replace function public.record_portfolio_transaction(
  p_symbol text,
  p_type text,
  p_lots integer,
  p_price_per_share numeric,
  p_fee numeric default 0,
  p_transaction_date date default null,
  p_note text default '',
  p_is_demo boolean default false,
  p_wallet_id uuid default null
)
returns public.portfolio_transactions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_tx public.portfolio_transactions;
  v_symbol text := upper(btrim(p_symbol));
  v_date date := coalesce(p_transaction_date, (now() at time zone 'Asia/Jakarta')::date);
  v_lots integer := 0;
  v_wallet public.wallets;
  v_total numeric;
  r record;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if not exists (select 1 from public.stocks where symbol = v_symbol and is_active) then
    raise exception 'SAHAM_TIDAK_DITEMUKAN';
  end if;
  if p_type is null or p_type not in ('buy', 'sell') then
    raise exception 'TIPE_TRANSAKSI_TIDAK_VALID';
  end if;
  if p_lots is null or p_lots <= 0 then
    raise exception 'LOTS_TIDAK_VALID';
  end if;
  if p_price_per_share is null or p_price_per_share < 0 then
    raise exception 'HARGA_TIDAK_VALID';
  end if;
  if coalesce(p_fee, 0) < 0 then
    raise exception 'FEE_TIDAK_VALID';
  end if;

  if p_wallet_id is not null then
    select * into v_wallet from public.wallets
    where id = p_wallet_id and user_id = v_uid
    for update;
    if not found then
      raise exception 'DOMPET_TIDAK_DITEMUKAN';
    end if;
    if v_wallet.is_archived then
      raise exception 'DOMPET_DIARSIPKAN';
    end if;
    if p_type = 'buy' then
      v_total := round(p_lots * 100 * p_price_per_share + coalesce(p_fee, 0), 2);
      if v_wallet.current_balance < v_total then
        raise exception 'SALDO_TIDAK_CUKUP';
      end if;
    end if;
  end if;

  -- Validasi kronologis: lots tidak boleh negatif di titik mana pun
  for r in
    select type, lots, transaction_date, created_at
    from public.portfolio_transactions
    where user_id = v_uid and symbol = v_symbol
    union all
    select p_type, p_lots, v_date, now()
    order by transaction_date asc, created_at asc
  loop
    if r.type = 'buy' then
      v_lots := v_lots + r.lots;
    else
      v_lots := v_lots - r.lots;
    end if;
    if v_lots < 0 then
      raise exception 'LOTS_TIDAK_CUKUP';
    end if;
  end loop;

  insert into public.portfolio_transactions (
    user_id, symbol, type, lots, price_per_share, fee, transaction_date, note, is_demo, wallet_id
  )
  values (
    v_uid, v_symbol, p_type, p_lots, round(p_price_per_share, 2), coalesce(p_fee, 0), v_date,
    coalesce(btrim(p_note), ''), coalesce(p_is_demo, false), p_wallet_id
  )
  returning * into v_tx;

  if p_wallet_id is not null then
    if p_type = 'buy' then
      update public.wallets
      set current_balance = current_balance - round(p_lots * 100 * p_price_per_share + coalesce(p_fee, 0), 2),
          updated_at = now()
      where id = p_wallet_id and user_id = v_uid;
    else
      update public.wallets
      set current_balance = current_balance + round(p_lots * 100 * p_price_per_share - coalesce(p_fee, 0), 2),
          updated_at = now()
      where id = p_wallet_id and user_id = v_uid;
    end if;
  end if;

  return v_tx;
end;
$$;

create or replace function public.update_portfolio_transaction(
  p_id uuid,
  p_symbol text,
  p_type text,
  p_lots integer,
  p_price_per_share numeric,
  p_fee numeric default 0,
  p_transaction_date date default null,
  p_note text default '',
  p_wallet_id uuid default null
)
returns public.portfolio_transactions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_old public.portfolio_transactions;
  v_tx public.portfolio_transactions;
  v_wallet public.wallets;
  v_symbol text := upper(btrim(p_symbol));
  v_date date := coalesce(p_transaction_date, (now() at time zone 'Asia/Jakarta')::date);
  v_lots integer := 0;
  v_available numeric;
  v_total numeric;
  r record;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_old from public.portfolio_transactions
  where id = p_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'TRANSAKSI_PORTOFOLIO_TIDAK_DITEMUKAN';
  end if;

  if not exists (select 1 from public.stocks where symbol = v_symbol and is_active) then
    raise exception 'SAHAM_TIDAK_DITEMUKAN';
  end if;
  if p_type is null or p_type not in ('buy', 'sell') then
    raise exception 'TIPE_TRANSAKSI_TIDAK_VALID';
  end if;
  if p_lots is null or p_lots <= 0 then
    raise exception 'LOTS_TIDAK_VALID';
  end if;
  if p_price_per_share is null or p_price_per_share < 0 then
    raise exception 'HARGA_TIDAK_VALID';
  end if;
  if coalesce(p_fee, 0) < 0 then
    raise exception 'FEE_TIDAK_VALID';
  end if;

  if p_wallet_id is not null then
    select * into v_wallet from public.wallets
    where id = p_wallet_id and user_id = v_uid
    for update;
    if not found then
      raise exception 'DOMPET_TIDAK_DITEMUKAN';
    end if;
    if v_wallet.is_archived then
      raise exception 'DOMPET_DIARSIPKAN';
    end if;
    if p_type = 'buy' then
      v_available := v_wallet.current_balance;
      if v_old.wallet_id = p_wallet_id then
        if v_old.type = 'buy' then
          v_available := v_available + round(v_old.lots * 100 * v_old.price_per_share + coalesce(v_old.fee, 0), 2);
        else
          v_available := v_available - round(v_old.lots * 100 * v_old.price_per_share - coalesce(v_old.fee, 0), 2);
        end if;
      end if;
      v_total := round(p_lots * 100 * p_price_per_share + coalesce(p_fee, 0), 2);
      if v_available < v_total then
        raise exception 'SALDO_TIDAK_CUKUP';
      end if;
    end if;
  end if;

  -- Sisa riwayat simbol lama harus tetap valid
  v_lots := 0;
  for r in
    select type, lots, transaction_date, created_at
    from public.portfolio_transactions
    where user_id = v_uid and symbol = v_old.symbol and id <> p_id
    order by transaction_date asc, created_at asc
  loop
    if r.type = 'buy' then v_lots := v_lots + r.lots; else v_lots := v_lots - r.lots; end if;
    if v_lots < 0 then raise exception 'LOTS_TIDAK_CUKUP'; end if;
  end loop;

  -- Riwayat simbol baru termasuk transaksi yang diubah
  v_lots := 0;
  for r in
    select type, lots, transaction_date, created_at
    from (
      select type, lots, transaction_date, created_at
      from public.portfolio_transactions
      where user_id = v_uid and symbol = v_symbol and id <> p_id
      union all
      select p_type, p_lots, v_date, v_old.created_at
    ) history
    order by transaction_date asc, created_at asc
  loop
    if r.type = 'buy' then v_lots := v_lots + r.lots; else v_lots := v_lots - r.lots; end if;
    if v_lots < 0 then raise exception 'LOTS_TIDAK_CUKUP'; end if;
  end loop;

  -- Batalkan efek dompet lama
  if v_old.wallet_id is not null then
    if v_old.type = 'buy' then
      update public.wallets
      set current_balance = current_balance + round(v_old.lots * 100 * v_old.price_per_share + coalesce(v_old.fee, 0), 2),
          updated_at = now()
      where id = v_old.wallet_id and user_id = v_uid;
    else
      update public.wallets
      set current_balance = current_balance - round(v_old.lots * 100 * v_old.price_per_share - coalesce(v_old.fee, 0), 2),
          updated_at = now()
      where id = v_old.wallet_id and user_id = v_uid;
    end if;
  end if;

  update public.portfolio_transactions
  set symbol = v_symbol,
      type = p_type,
      lots = p_lots,
      price_per_share = round(p_price_per_share, 2),
      fee = coalesce(p_fee, 0),
      transaction_date = v_date,
      note = coalesce(btrim(p_note), ''),
      wallet_id = p_wallet_id
  where id = p_id and user_id = v_uid
  returning * into v_tx;

  -- Terapkan efek dompet baru
  if p_wallet_id is not null then
    if p_type = 'buy' then
      update public.wallets
      set current_balance = current_balance - round(p_lots * 100 * p_price_per_share + coalesce(p_fee, 0), 2),
          updated_at = now()
      where id = p_wallet_id and user_id = v_uid;
    else
      update public.wallets
      set current_balance = current_balance + round(p_lots * 100 * p_price_per_share - coalesce(p_fee, 0), 2),
          updated_at = now()
      where id = p_wallet_id and user_id = v_uid;
    end if;
  end if;

  return v_tx;
end;
$$;

create or replace function public.delete_portfolio_transaction(p_id uuid)
returns public.portfolio_transactions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_old public.portfolio_transactions;
  v_lots integer := 0;
  r record;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_old from public.portfolio_transactions
  where id = p_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'TRANSAKSI_PORTOFOLIO_TIDAK_DITEMUKAN';
  end if;

  for r in
    select type, lots, transaction_date, created_at
    from public.portfolio_transactions
    where user_id = v_uid and symbol = v_old.symbol and id <> p_id
    order by transaction_date asc, created_at asc
  loop
    if r.type = 'buy' then v_lots := v_lots + r.lots; else v_lots := v_lots - r.lots; end if;
    if v_lots < 0 then raise exception 'LOTS_TIDAK_CUKUP'; end if;
  end loop;

  delete from public.portfolio_transactions where id = p_id and user_id = v_uid;

  if v_old.wallet_id is not null then
    if v_old.type = 'buy' then
      update public.wallets
      set current_balance = current_balance + round(v_old.lots * 100 * v_old.price_per_share + coalesce(v_old.fee, 0), 2),
          updated_at = now()
      where id = v_old.wallet_id and user_id = v_uid;
    else
      update public.wallets
      set current_balance = current_balance - round(v_old.lots * 100 * v_old.price_per_share - coalesce(v_old.fee, 0), 2),
          updated_at = now()
      where id = v_old.wallet_id and user_id = v_uid;
    end if;
  end if;

  return v_old;
end;
$$;

revoke execute on function public.record_portfolio_transaction(text, text, integer, numeric, numeric, date, text, boolean, uuid) from public, anon;
grant execute on function public.record_portfolio_transaction(text, text, integer, numeric, numeric, date, text, boolean, uuid) to authenticated, service_role;

revoke execute on function public.update_portfolio_transaction(uuid, text, text, integer, numeric, numeric, date, text, uuid) from public, anon;
grant execute on function public.update_portfolio_transaction(uuid, text, text, integer, numeric, numeric, date, text, uuid) to authenticated, service_role;

revoke execute on function public.delete_portfolio_transaction(uuid) from public, anon;
grant execute on function public.delete_portfolio_transaction(uuid) to authenticated, service_role;
