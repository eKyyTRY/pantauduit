-- Jalankan sekali di Supabase SQL Editor (gabungan migrasi 007 + 008)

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
