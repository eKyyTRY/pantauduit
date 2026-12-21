-- PantauDuit - dukungan sinkronisasi data cloud
-- Melengkapi kolom dan RPC yang dibutuhkan StoreProvider mode Supabase.
-- Semua RPC pengguna memakai auth.uid() dan tidak menerima user_id dari client.

-- ---------------------------------------------------------------------------
-- Kolom tambahan
-- ---------------------------------------------------------------------------
alter table public.assets add column if not exists auto_valuation boolean not null default false;
alter table public.transactions add column if not exists receipt_name text;
alter table public.ai_messages add column if not exists meta jsonb;

-- ---------------------------------------------------------------------------
-- Trigger valuasi aset: pertahankan sumber valuasi otomatis untuk emas
-- ---------------------------------------------------------------------------
create or replace function public.sync_asset_latest_valuation()
returns trigger
language plpgsql
as $$
declare
  v_value numeric(16,2);
  v_asset public.assets;
begin
  select v.value into v_value
  from public.asset_valuations v
  where v.asset_id = new.asset_id
  order by v.valued_at desc, v.created_at desc
  limit 1;

  select * into v_asset from public.assets where id = new.asset_id;

  if v_value is not null and v_asset.id is not null then
    update public.assets
    set current_value = v_value,
        valuation_updated_at = now(),
        valuation_source = case
          when v_asset.category = 'gold' and v_asset.auto_valuation then 'api'
          else 'manual'
        end
    where id = new.asset_id;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Dompet
-- ---------------------------------------------------------------------------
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
    where w.id = p_id and w.user_id = v_uid
    returning * into v_wallet;
  end if;

  return v_wallet;
end;
$$;

create or replace function public.archive_wallet(p_id uuid, p_archived boolean)
returns public.wallets
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_wallet public.wallets;
  v_active integer;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_wallet from public.wallets
  where id = p_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'DOMPET_TIDAK_DITEMUKAN';
  end if;

  if coalesce(p_archived, false) then
    if v_wallet.is_archived then
      return v_wallet;
    end if;
    select count(*) into v_active from public.wallets
    where user_id = v_uid and not is_archived;
    if v_active <= 1 then
      raise exception 'MINIMAL_SATU_DOMPET_AKTIF';
    end if;
    if v_wallet.is_default then
      raise exception 'DOMPET_DEFAULT_TIDAK_BISA_DIARSIPKAN';
    end if;
    update public.wallets
    set is_archived = true
    where id = p_id and user_id = v_uid
    returning * into v_wallet;
  else
    update public.wallets
    set is_archived = false,
        is_default = case
          when not exists (
            select 1 from public.wallets w
            where w.user_id = v_uid and w.id <> p_id and w.is_default and not w.is_archived
          ) then true
          else is_default
        end
    where id = p_id and user_id = v_uid
    returning * into v_wallet;
  end if;

  return v_wallet;
end;
$$;

create or replace function public.delete_wallet(p_id uuid)
returns public.wallets
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_wallet public.wallets;
  v_replacement uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_wallet from public.wallets
  where id = p_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'DOMPET_TIDAK_DITEMUKAN';
  end if;

  if exists (
    select 1 from public.transactions t
    where t.user_id = v_uid and (t.wallet_id = p_id or t.to_wallet_id = p_id)
  ) then
    raise exception 'DOMPET_PUNYA_TRANSAKSI';
  end if;

  delete from public.wallets where id = p_id and user_id = v_uid;

  if v_wallet.is_default then
    select w.id into v_replacement from public.wallets w
    where w.user_id = v_uid and not w.is_archived
    order by w.created_at asc
    limit 1;
    if v_replacement is null then
      select w.id into v_replacement from public.wallets w
      where w.user_id = v_uid
      order by w.created_at asc
      limit 1;
    end if;
    if v_replacement is not null then
      update public.wallets set is_default = true
      where id = v_replacement and user_id = v_uid;
    end if;
  end if;

  return v_wallet;
end;
$$;

create or replace function public.set_default_wallet(p_id uuid)
returns public.wallets
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_wallet public.wallets;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_wallet from public.wallets
  where id = p_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'DOMPET_TIDAK_DITEMUKAN';
  end if;
  if v_wallet.is_archived then
    raise exception 'DOMPET_ARSIP_TIDAK_BISA_DEFAULT';
  end if;

  update public.wallets
  set is_default = false
  where user_id = v_uid and is_default and id <> p_id;

  update public.wallets
  set is_default = true
  where id = p_id and user_id = v_uid
  returning * into v_wallet;

  return v_wallet;
end;
$$;

-- ---------------------------------------------------------------------------
-- Kategori
-- ---------------------------------------------------------------------------
create or replace function public.save_category(
  p_id uuid,
  p_name text,
  p_type text,
  p_color text default '#94A3B8',
  p_icon text default 'circle-ellipsis',
  p_sort_order integer default null,
  p_is_demo boolean default false
)
returns public.categories
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_category public.categories;
  v_name text := btrim(coalesce(p_name, ''));
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 40 then
    raise exception 'NAMA_KATEGORI_TIDAK_VALID';
  end if;
  if p_type is null or p_type not in ('income', 'expense') then
    raise exception 'TIPE_KATEGORI_TIDAK_VALID';
  end if;
  if exists (
    select 1 from public.categories c
    where c.user_id = v_uid
      and not c.is_archived
      and c.type = p_type
      and lower(btrim(c.name)) = lower(v_name)
      and (p_id is null or c.id <> p_id)
  ) then
    raise exception 'KATEGORI_SUDAH_ADA';
  end if;

  if p_id is null then
    insert into public.categories (user_id, name, type, icon, color, is_default, sort_order, is_demo)
    values (
      v_uid, v_name, p_type, coalesce(p_icon, 'circle-ellipsis'), coalesce(p_color, '#94A3B8'),
      false,
      coalesce(p_sort_order, (
        select coalesce(max(c.sort_order), -1) + 1 from public.categories c where c.user_id = v_uid
      )),
      coalesce(p_is_demo, false)
    )
    returning * into v_category;
  else
    update public.categories
    set name = v_name,
        color = coalesce(p_color, '#94A3B8'),
        icon = coalesce(p_icon, 'circle-ellipsis')
    where id = p_id and user_id = v_uid
    returning * into v_category;
    if not found then
      raise exception 'KATEGORI_TIDAK_DITEMUKAN';
    end if;
  end if;

  return v_category;
end;
$$;

create or replace function public.archive_category(p_id uuid, p_archived boolean)
returns public.categories
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_category public.categories;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_category from public.categories
  where id = p_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'KATEGORI_TIDAK_DITEMUKAN';
  end if;

  if not coalesce(p_archived, false) then
    if exists (
      select 1 from public.categories c
      where c.user_id = v_uid
        and not c.is_archived
        and c.type = v_category.type
        and lower(btrim(c.name)) = lower(btrim(v_category.name))
        and c.id <> p_id
    ) then
      raise exception 'KATEGORI_SUDAH_ADA';
    end if;
  end if;

  update public.categories
  set is_archived = coalesce(p_archived, false)
  where id = p_id and user_id = v_uid
  returning * into v_category;

  return v_category;
end;
$$;

create or replace function public.delete_category(p_id uuid)
returns public.categories
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_category public.categories;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_category from public.categories
  where id = p_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'KATEGORI_TIDAK_DITEMUKAN';
  end if;

  if exists (select 1 from public.transactions t where t.user_id = v_uid and t.category_id = p_id) then
    raise exception 'KATEGORI_DIPAKAI_TRANSAKSI';
  end if;

  delete from public.categories where id = p_id and user_id = v_uid;
  return v_category;
end;
$$;

-- ---------------------------------------------------------------------------
-- Target tabungan
-- ---------------------------------------------------------------------------
create or replace function public.save_goal(
  p_id uuid,
  p_name text,
  p_target_amount numeric,
  p_deadline date,
  p_start_date date default null,
  p_icon text default 'piggy-bank',
  p_color text default '#10B981',
  p_notes text default '',
  p_is_demo boolean default false
)
returns public.saving_goals
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_goal public.saving_goals;
  v_name text := btrim(coalesce(p_name, ''));
  v_start date := coalesce(p_start_date, (now() at time zone 'Asia/Jakarta')::date);
  v_saved numeric(16,2);
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'NAMA_TARGET_TIDAK_VALID';
  end if;
  if p_target_amount is null or p_target_amount <= 0 then
    raise exception 'NOMINAL_TIDAK_VALID';
  end if;
  if p_deadline is null then
    raise exception 'TANGGAL_WAJIB_DIISI';
  end if;
  if p_deadline < v_start then
    raise exception 'TANGGAL_TIDAK_VALID';
  end if;

  if p_id is null then
    insert into public.saving_goals (
      user_id, name, target_amount, deadline, start_date, status, icon, color, notes, is_demo
    )
    values (
      v_uid, v_name, round(p_target_amount, 2), p_deadline, v_start, 'active',
      coalesce(p_icon, 'piggy-bank'), coalesce(p_color, '#10B981'), coalesce(btrim(p_notes), ''),
      coalesce(p_is_demo, false)
    )
    returning * into v_goal;
  else
    select * into v_goal from public.saving_goals
    where id = p_id and user_id = v_uid
    for update;
    if not found then
      raise exception 'TARGET_TIDAK_DITEMUKAN';
    end if;

    select coalesce(sum(c.amount), 0) into v_saved
    from public.goal_contributions c
    where c.goal_id = p_id and c.user_id = v_uid;

    update public.saving_goals
    set name = v_name,
        target_amount = round(p_target_amount, 2),
        deadline = p_deadline,
        start_date = v_start,
        icon = coalesce(p_icon, icon),
        color = coalesce(p_color, color),
        notes = coalesce(btrim(p_notes), ''),
        status = case
          when status = 'archived' then 'archived'
          when v_saved >= round(p_target_amount, 2) then 'achieved'
          else 'active'
        end
    where id = p_id and user_id = v_uid
    returning * into v_goal;
  end if;

  return v_goal;
end;
$$;

create or replace function public.set_goal_archived(p_id uuid, p_archived boolean)
returns public.saving_goals
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_goal public.saving_goals;
  v_saved numeric(16,2);
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_goal from public.saving_goals
  where id = p_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'TARGET_TIDAK_DITEMUKAN';
  end if;

  if coalesce(p_archived, false) then
    update public.saving_goals set status = 'archived'
    where id = p_id and user_id = v_uid
    returning * into v_goal;
  else
    select coalesce(sum(c.amount), 0) into v_saved
    from public.goal_contributions c
    where c.goal_id = p_id and c.user_id = v_uid;
    update public.saving_goals
    set status = case when v_saved >= target_amount then 'achieved' else 'active' end
    where id = p_id and user_id = v_uid
    returning * into v_goal;
  end if;

  return v_goal;
end;
$$;

-- ---------------------------------------------------------------------------
-- Valuasi aset
-- ---------------------------------------------------------------------------
create or replace function public.record_asset_valuation(
  p_asset_id uuid,
  p_value numeric,
  p_valued_at date default null,
  p_note text default '',
  p_source text default 'manual',
  p_is_demo boolean default false
)
returns public.asset_valuations
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_asset public.assets;
  v_row public.asset_valuations;
  v_date date := coalesce(p_valued_at, (now() at time zone 'Asia/Jakarta')::date);
  v_value numeric(16,2) := round(p_value, 2);
  v_source text := coalesce(p_source, 'manual');
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if p_value is null or p_value < 0 then
    raise exception 'NILAI_TIDAK_VALID';
  end if;
  if v_source not in ('manual', 'api') then
    raise exception 'SUMBER_VALUASI_TIDAK_VALID';
  end if;

  select * into v_asset from public.assets
  where id = p_asset_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'ASET_TIDAK_DITEMUKAN';
  end if;
  if v_source = 'manual' and v_asset.category = 'gold' and v_asset.auto_valuation then
    raise exception 'ASET_VALUASI_OTOMATIS';
  end if;

  if v_source = 'api' then
    update public.asset_valuations
    set value = v_value, note = coalesce(btrim(p_note), 'Harga emas otomatis')
    where id = (
      select id from public.asset_valuations
      where asset_id = p_asset_id and user_id = v_uid and valued_at = v_date
      order by created_at desc
      limit 1
    )
    returning * into v_row;
  end if;

  if v_row.id is null then
    insert into public.asset_valuations (user_id, asset_id, value, valued_at, note, is_demo)
    values (v_uid, p_asset_id, v_value, v_date, coalesce(btrim(p_note), ''), coalesce(p_is_demo, false))
    returning * into v_row;
  end if;

  update public.assets
  set current_value = v_value,
      valuation_source = v_source,
      valuation_updated_at = now(),
      auto_valuation = case when v_source = 'manual' then false else auto_valuation end
  where id = p_asset_id and user_id = v_uid;

  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sinkronisasi valuasi emas otomatis (harga pasar global)
-- ---------------------------------------------------------------------------
create or replace function public.sync_gold_asset_valuations(
  p_price_per_gram numeric,
  p_fetched_at timestamptz default now()
)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_asset public.assets;
  v_value numeric(16,2);
  v_date date := (coalesce(p_fetched_at, now()) at time zone 'Asia/Jakarta')::date;
  v_count integer := 0;
  v_row_id uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if p_price_per_gram is null or p_price_per_gram <= 0 then
    return 0;
  end if;

  for v_asset in
    select * from public.assets
    where user_id = v_uid and category = 'gold' and auto_valuation
  loop
    v_value := round(p_price_per_gram * v_asset.quantity, 2);

    select id into v_row_id from public.asset_valuations
    where asset_id = v_asset.id and user_id = v_uid and valued_at = v_date
    order by created_at desc
    limit 1;

    if v_row_id is not null then
      update public.asset_valuations
      set value = v_value, note = 'Harga emas otomatis'
      where id = v_row_id;
    else
      insert into public.asset_valuations (user_id, asset_id, value, valued_at, note, is_demo)
      values (v_uid, v_asset.id, v_value, v_date, 'Harga emas otomatis', v_asset.is_demo);
    end if;

    update public.assets
    set current_value = v_value,
        valuation_source = 'api',
        valuation_updated_at = coalesce(p_fetched_at, now())
    where id = v_asset.id and user_id = v_uid;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Refresh snapshot harian milik pengguna yang sedang login
-- ---------------------------------------------------------------------------
create or replace function public.refresh_user_snapshots(p_snapshot_date date default null)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_date date := coalesce(p_snapshot_date, (now() at time zone 'Asia/Jakarta')::date);
  v_wallets numeric(16,2);
  v_assets numeric(16,2);
  v_market numeric(16,2);
  v_cost numeric(16,2);
  v_has_transactions boolean;
  v_has_assets boolean;
  v_has_portfolio boolean;
  v_has_demo boolean;
  v_has_real boolean;
  v_is_demo boolean := false;
  v_count integer := 0;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select coalesce(sum(w.current_balance), 0) into v_wallets
  from public.wallets w
  where w.user_id = v_uid and not w.is_archived;

  select coalesce(sum(a.current_value), 0) into v_assets
  from public.assets a
  where a.user_id = v_uid and a.current_value is not null;

  select coalesce(sum(h.market_value), 0), coalesce(sum(h.cost_basis), 0)
  into v_market, v_cost
  from public.portfolio_holdings h
  where h.user_id = v_uid;

  select exists (select 1 from public.transactions t where t.user_id = v_uid) into v_has_transactions;
  select exists (select 1 from public.assets a where a.user_id = v_uid) into v_has_assets;
  select exists (select 1 from public.portfolio_transactions p where p.user_id = v_uid) into v_has_portfolio;

  select
    coalesce(bool_or(x.is_demo), false),
    coalesce(bool_or(not x.is_demo), false)
  into v_has_demo, v_has_real
  from (
    select w.is_demo from public.wallets w where w.user_id = v_uid and not w.is_archived
    union all
    select t.is_demo from public.transactions t where t.user_id = v_uid
    union all
    select a.is_demo from public.assets a where a.user_id = v_uid
    union all
    select g.is_demo from public.saving_goals g where g.user_id = v_uid
    union all
    select p.is_demo from public.portfolio_transactions p where p.user_id = v_uid
  ) x;
  v_is_demo := v_has_demo and not v_has_real;

  if v_wallets <> 0 or v_assets <> 0 or v_market <> 0 or v_has_transactions or v_has_assets or v_has_portfolio then
    insert into public.net_worth_snapshots (
      user_id, snapshot_date, wallets_total, assets_total, investments_total, net_worth, is_demo
    )
    values (
      v_uid, v_date, v_wallets, v_assets, v_market, v_wallets + v_assets + v_market, v_is_demo
    )
    on conflict (user_id, snapshot_date) do update
    set wallets_total = excluded.wallets_total,
        assets_total = excluded.assets_total,
        investments_total = excluded.investments_total,
        net_worth = excluded.net_worth,
        is_demo = excluded.is_demo;
    v_count := v_count + 1;

    if v_cost > 0 or v_market <> 0 or v_has_portfolio then
      insert into public.portfolio_snapshots (
        user_id, snapshot_date, market_value, cost_basis, unrealized_pl, is_demo
      )
      values (
        v_uid, v_date, v_market, v_cost, v_market - v_cost, v_is_demo
      )
      on conflict (user_id, snapshot_date) do update
      set market_value = excluded.market_value,
          cost_basis = excluded.cost_basis,
          unrealized_pl = excluded.unrealized_pl,
          is_demo = excluded.is_demo;
      v_count := v_count + 1;
    end if;
  end if;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Kebijakan tambahan: pembaruan valuasi hari yang sama & deteksi mode demo
-- ---------------------------------------------------------------------------
drop policy if exists "asset_valuations_update_own" on public.asset_valuations;
create policy "asset_valuations_update_own" on public.asset_valuations
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.is_demo_mode()
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  with rows as (
    select is_demo from public.wallets where user_id = auth.uid()
    union all
    select is_demo from public.transactions where user_id = auth.uid()
    union all
    select is_demo from public.assets where user_id = auth.uid()
    union all
    select is_demo from public.saving_goals where user_id = auth.uid()
    union all
    select is_demo from public.portfolio_transactions where user_id = auth.uid()
  )
  select coalesce(bool_or(is_demo), false) and not coalesce(bool_or(not is_demo), false)
  from rows;
$$;

-- ---------------------------------------------------------------------------
-- Hak eksekusi fungsi
-- ---------------------------------------------------------------------------
revoke execute on function public.is_demo_mode() from public, anon;
grant execute on function public.is_demo_mode() to authenticated, service_role;

revoke execute on function public.save_wallet(uuid, text, text, text, text, numeric, text, text, boolean) from public, anon;
grant execute on function public.save_wallet(uuid, text, text, text, text, numeric, text, text, boolean) to authenticated, service_role;

revoke execute on function public.archive_wallet(uuid, boolean) from public, anon;
grant execute on function public.archive_wallet(uuid, boolean) to authenticated, service_role;

revoke execute on function public.delete_wallet(uuid) from public, anon;
grant execute on function public.delete_wallet(uuid) to authenticated, service_role;

revoke execute on function public.set_default_wallet(uuid) from public, anon;
grant execute on function public.set_default_wallet(uuid) to authenticated, service_role;

revoke execute on function public.save_category(uuid, text, text, text, text, integer, boolean) from public, anon;
grant execute on function public.save_category(uuid, text, text, text, text, integer, boolean) to authenticated, service_role;

revoke execute on function public.archive_category(uuid, boolean) from public, anon;
grant execute on function public.archive_category(uuid, boolean) to authenticated, service_role;

revoke execute on function public.delete_category(uuid) from public, anon;
grant execute on function public.delete_category(uuid) to authenticated, service_role;

revoke execute on function public.save_goal(uuid, text, numeric, date, date, text, text, text, boolean) from public, anon;
grant execute on function public.save_goal(uuid, text, numeric, date, date, text, text, text, boolean) to authenticated, service_role;

revoke execute on function public.set_goal_archived(uuid, boolean) from public, anon;
grant execute on function public.set_goal_archived(uuid, boolean) to authenticated, service_role;

revoke execute on function public.record_asset_valuation(uuid, numeric, date, text, text, boolean) from public, anon;
grant execute on function public.record_asset_valuation(uuid, numeric, date, text, text, boolean) to authenticated, service_role;

revoke execute on function public.sync_gold_asset_valuations(numeric, timestamptz) from public, anon;
grant execute on function public.sync_gold_asset_valuations(numeric, timestamptz) to authenticated, service_role;

revoke execute on function public.refresh_user_snapshots(date) from public, anon;
grant execute on function public.refresh_user_snapshots(date) to authenticated, service_role;
