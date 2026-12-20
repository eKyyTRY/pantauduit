-- CatatDuit - RLS, hak akses, dan Storage
-- Default deny. Semua tabel milik pengguna hanya dapat diakses pemiliknya (auth.uid()).
-- stocks dan stock_price_history hanya SELECT untuk authenticated; tulis lewat service role.

alter table public.profiles enable row level security;
alter table public.wallets enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.assets enable row level security;
alter table public.asset_valuations enable row level security;
alter table public.saving_goals enable row level security;
alter table public.goal_contributions enable row level security;
alter table public.stocks enable row level security;
alter table public.stock_price_history enable row level security;
alter table public.portfolio_transactions enable row level security;
alter table public.watchlist enable row level security;
alter table public.dividends enable row level security;
alter table public.net_worth_snapshots enable row level security;
alter table public.portfolio_snapshots enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.market_refresh_locks enable row level security;

-- ---------------------------------------------------------------------------
-- profiles (id = auth.uid())
-- ---------------------------------------------------------------------------
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = auth.uid());

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (id = auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- Tabel milik pengguna: SELECT / INSERT / UPDATE / DELETE hanya baris sendiri
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
  tables text[] := array[
    'wallets',
    'categories',
    'transactions',
    'assets',
    'asset_valuations',
    'saving_goals',
    'goal_contributions',
    'portfolio_transactions',
    'watchlist',
    'dividends',
    'net_worth_snapshots',
    'portfolio_snapshots',
    'ai_conversations',
    'ai_messages'
  ];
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

-- asset_valuations dan ai_messages bersifat append-only:
-- koreksi dengan entri baru, penghapusan mengikuti induk (cascade) atau pembersihan data demo.
drop policy if exists "asset_valuations_update_own" on public.asset_valuations;
drop policy if exists "asset_valuations_delete_own" on public.asset_valuations;
drop policy if exists "ai_messages_update_own" on public.ai_messages;
drop policy if exists "ai_messages_delete_own" on public.ai_messages;

-- ai_messages: pastikan percakapan induk juga milik pengguna yang sama
drop policy if exists "ai_messages_insert_own" on public.ai_messages;
create policy "ai_messages_insert_own" on public.ai_messages
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.ai_conversations c
      where c.id = conversation_id and c.user_id = auth.uid()
    )
  );

-- asset_valuations: pastikan aset induk juga milik pengguna yang sama
drop policy if exists "asset_valuations_insert_own" on public.asset_valuations;
create policy "asset_valuations_insert_own" on public.asset_valuations
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.assets a
      where a.id = asset_id and a.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- market_refresh_locks (cooldown refresh manual per pengguna)
-- ---------------------------------------------------------------------------
drop policy if exists "market_refresh_locks_select_own" on public.market_refresh_locks;
create policy "market_refresh_locks_select_own" on public.market_refresh_locks
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "market_refresh_locks_insert_own" on public.market_refresh_locks;
create policy "market_refresh_locks_insert_own" on public.market_refresh_locks
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "market_refresh_locks_update_own" on public.market_refresh_locks;
create policy "market_refresh_locks_update_own" on public.market_refresh_locks
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Data pasar global: read-only untuk authenticated
-- ---------------------------------------------------------------------------
drop policy if exists "stocks_read_authenticated" on public.stocks;
create policy "stocks_read_authenticated" on public.stocks
  for select to authenticated using (true);

drop policy if exists "stock_price_history_read_authenticated" on public.stock_price_history;
create policy "stock_price_history_read_authenticated" on public.stock_price_history
  for select to authenticated using (true);

-- Tidak ada policy insert/update/delete untuk anon/authenticated pada stocks
-- dan stock_price_history. Penulisan hanya lewat service role (cron/route server).

-- ---------------------------------------------------------------------------
-- Storage: bucket privat receipts & avatars
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('receipts', 'receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- receipts/{user_id}/{transaction_id}/{uuid}.{ext}
drop policy if exists "receipts_select_own" on storage.objects;
create policy "receipts_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "receipts_insert_own" on storage.objects;
create policy "receipts_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
    and array_length(storage.foldername(name), 1) >= 3
  );

drop policy if exists "receipts_update_own" on storage.objects;
create policy "receipts_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "receipts_delete_own" on storage.objects;
create policy "receipts_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

-- avatars/{user_id}/{uuid}.{ext}
drop policy if exists "avatars_select_own" on storage.objects;
create policy "avatars_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_insert_own" on storage.objects;
create policy "avatars_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and array_length(storage.foldername(name), 1) >= 2
  );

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
-- Hak akses tabel
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.stocks from authenticated;
revoke insert, update, delete on public.stock_price_history from authenticated;
revoke all on public.stocks from anon;
revoke all on public.stock_price_history from anon;
revoke all on all tables in schema public from anon;

grant all on all tables in schema public to service_role;
grant select on public.portfolio_holdings to authenticated, service_role;
