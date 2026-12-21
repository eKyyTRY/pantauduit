-- PantauDuit - RPC atomik
-- Semua RPC pengguna memakai auth.uid() dan memeriksa kepemilikan ID yang diberikan.
-- Tidak ada RPC pengguna yang menerima user_id dari client.

-- ===========================================================================
-- Transaksi & saldo dompet
-- ===========================================================================
create or replace function public.create_transaction(
  p_type text,
  p_amount numeric,
  p_occurred_at timestamptz,
  p_wallet_id uuid,
  p_category_id uuid default null,
  p_to_wallet_id uuid default null,
  p_description text default '',
  p_payment_method text default 'other',
  p_receipt_path text default null,
  p_idempotency_key text default null,
  p_is_demo boolean default false
)
returns public.transactions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_tx public.transactions;
  v_wallet public.wallets;
  v_to_wallet public.wallets;
  v_category public.categories;
  v_amount numeric(16,2) := round(p_amount, 2);
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  if p_idempotency_key is not null then
    select * into v_tx from public.transactions
    where user_id = v_uid and idempotency_key = p_idempotency_key;
    if found then
      return v_tx;
    end if;
  end if;

  if p_type is null or p_type not in ('income', 'expense', 'transfer') then
    raise exception 'TIPE_TRANSAKSI_TIDAK_VALID';
  end if;
  if p_amount is null or v_amount <= 0 then
    raise exception 'NOMINAL_TIDAK_VALID';
  end if;
  if p_occurred_at is null then
    raise exception 'TANGGAL_WAJIB_DIISI';
  end if;

  select * into v_wallet from public.wallets where id = p_wallet_id and user_id = v_uid;
  if not found then
    raise exception 'DOMPET_TIDAK_DITEMUKAN';
  end if;
  if v_wallet.is_archived then
    raise exception 'DOMPET_DIARSIPKAN';
  end if;

  if p_type = 'transfer' then
    if p_to_wallet_id is null or p_to_wallet_id = p_wallet_id then
      raise exception 'DOMPET_TUJUAN_TIDAK_VALID';
    end if;
    if p_category_id is not null then
      raise exception 'TRANSFER_TANPA_KATEGORI';
    end if;
    select * into v_to_wallet from public.wallets where id = p_to_wallet_id and user_id = v_uid;
    if not found then
      raise exception 'DOMPET_TUJUAN_TIDAK_DITEMUKAN';
    end if;
    if v_to_wallet.is_archived then
      raise exception 'DOMPET_TUJUAN_DIARSIPKAN';
    end if;
  else
    if p_to_wallet_id is not null then
      raise exception 'DOMPET_TUJUAN_HANYA_UNTUK_TRANSFER';
    end if;
    if p_category_id is null then
      raise exception 'KATEGORI_WAJIB_DIISI';
    end if;
    select * into v_category from public.categories where id = p_category_id and user_id = v_uid;
    if not found then
      raise exception 'KATEGORI_TIDAK_DITEMUKAN';
    end if;
    if v_category.type <> p_type then
      raise exception 'KATEGORI_TIDAK_SESUAI_TIPE';
    end if;
    if v_category.is_archived then
      raise exception 'KATEGORI_DIARSIPKAN';
    end if;
  end if;

  insert into public.transactions (
    user_id, type, amount, occurred_at, category_id, wallet_id, to_wallet_id,
    description, payment_method, receipt_path, idempotency_key, is_demo
  )
  values (
    v_uid,
    p_type,
    v_amount,
    p_occurred_at,
    case when p_type = 'transfer' then null else p_category_id end,
    p_wallet_id,
    case when p_type = 'transfer' then p_to_wallet_id else null end,
    coalesce(btrim(p_description), ''),
    coalesce(p_payment_method, 'other'),
    p_receipt_path,
    p_idempotency_key,
    coalesce(p_is_demo, false)
  )
  returning * into v_tx;

  if p_type = 'income' then
    update public.wallets
    set current_balance = current_balance + v_amount, updated_at = now()
    where id = p_wallet_id and user_id = v_uid;
  elsif p_type = 'expense' then
    update public.wallets
    set current_balance = current_balance - v_amount, updated_at = now()
    where id = p_wallet_id and user_id = v_uid;
  else
    update public.wallets
    set current_balance = current_balance - v_amount, updated_at = now()
    where id = p_wallet_id and user_id = v_uid;
    update public.wallets
    set current_balance = current_balance + v_amount, updated_at = now()
    where id = p_to_wallet_id and user_id = v_uid;
  end if;

  return v_tx;
exception
  when unique_violation then
    -- Dua retry bersamaan dengan idempotency_key sama: kembalikan baris yang sudah tersimpan.
    if p_idempotency_key is not null then
      select * into v_tx from public.transactions
      where user_id = v_uid and idempotency_key = p_idempotency_key;
      if found then
        return v_tx;
      end if;
    end if;
    raise;
end;
$$;

create or replace function public.create_transfer(
  p_amount numeric,
  p_occurred_at timestamptz,
  p_wallet_id uuid,
  p_to_wallet_id uuid,
  p_description text default '',
  p_payment_method text default 'bank_transfer',
  p_idempotency_key text default null,
  p_is_demo boolean default false
)
returns public.transactions
language sql
security invoker
set search_path = public
as $$
  select public.create_transaction(
    'transfer', p_amount, p_occurred_at, p_wallet_id, null, p_to_wallet_id,
    p_description, p_payment_method, null, p_idempotency_key, p_is_demo
  );
$$;

create or replace function public.update_transaction(
  p_id uuid,
  p_type text,
  p_amount numeric,
  p_occurred_at timestamptz,
  p_wallet_id uuid,
  p_category_id uuid default null,
  p_to_wallet_id uuid default null,
  p_description text default '',
  p_payment_method text default 'other',
  p_receipt_path text default null
)
returns public.transactions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_old public.transactions;
  v_tx public.transactions;
  v_wallet public.wallets;
  v_to_wallet public.wallets;
  v_category public.categories;
  v_amount numeric(16,2) := round(p_amount, 2);
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_old from public.transactions
  where id = p_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'TRANSAKSI_TIDAK_DITEMUKAN';
  end if;

  if p_type is null or p_type not in ('income', 'expense', 'transfer') then
    raise exception 'TIPE_TRANSAKSI_TIDAK_VALID';
  end if;
  if p_amount is null or v_amount <= 0 then
    raise exception 'NOMINAL_TIDAK_VALID';
  end if;
  if p_occurred_at is null then
    raise exception 'TANGGAL_WAJIB_DIISI';
  end if;

  select * into v_wallet from public.wallets where id = p_wallet_id and user_id = v_uid;
  if not found then
    raise exception 'DOMPET_TIDAK_DITEMUKAN';
  end if;
  if v_wallet.is_archived then
    raise exception 'DOMPET_DIARSIPKAN';
  end if;

  if p_type = 'transfer' then
    if p_to_wallet_id is null or p_to_wallet_id = p_wallet_id then
      raise exception 'DOMPET_TUJUAN_TIDAK_VALID';
    end if;
    if p_category_id is not null then
      raise exception 'TRANSFER_TANPA_KATEGORI';
    end if;
    select * into v_to_wallet from public.wallets where id = p_to_wallet_id and user_id = v_uid;
    if not found then
      raise exception 'DOMPET_TUJUAN_TIDAK_DITEMUKAN';
    end if;
    if v_to_wallet.is_archived then
      raise exception 'DOMPET_TUJUAN_DIARSIPKAN';
    end if;
  else
    if p_to_wallet_id is not null then
      raise exception 'DOMPET_TUJUAN_HANYA_UNTUK_TRANSFER';
    end if;
    if p_category_id is null then
      raise exception 'KATEGORI_WAJIB_DIISI';
    end if;
    select * into v_category from public.categories where id = p_category_id and user_id = v_uid;
    if not found then
      raise exception 'KATEGORI_TIDAK_DITEMUKAN';
    end if;
    if v_category.type <> p_type then
      raise exception 'KATEGORI_TIDAK_SESUAI_TIPE';
    end if;
    if v_category.is_archived then
      raise exception 'KATEGORI_DIARSIPKAN';
    end if;
  end if;

  -- Reverse efek transaksi lama
  if v_old.type = 'income' then
    update public.wallets
    set current_balance = current_balance - v_old.amount, updated_at = now()
    where id = v_old.wallet_id and user_id = v_uid;
  elsif v_old.type = 'expense' then
    update public.wallets
    set current_balance = current_balance + v_old.amount, updated_at = now()
    where id = v_old.wallet_id and user_id = v_uid;
  else
    update public.wallets
    set current_balance = current_balance + v_old.amount, updated_at = now()
    where id = v_old.wallet_id and user_id = v_uid;
    update public.wallets
    set current_balance = current_balance - v_old.amount, updated_at = now()
    where id = v_old.to_wallet_id and user_id = v_uid;
  end if;

  -- Apply efek transaksi baru
  if p_type = 'income' then
    update public.wallets
    set current_balance = current_balance + v_amount, updated_at = now()
    where id = p_wallet_id and user_id = v_uid;
  elsif p_type = 'expense' then
    update public.wallets
    set current_balance = current_balance - v_amount, updated_at = now()
    where id = p_wallet_id and user_id = v_uid;
  else
    update public.wallets
    set current_balance = current_balance - v_amount, updated_at = now()
    where id = p_wallet_id and user_id = v_uid;
    update public.wallets
    set current_balance = current_balance + v_amount, updated_at = now()
    where id = p_to_wallet_id and user_id = v_uid;
  end if;

  update public.transactions
  set type = p_type,
      amount = v_amount,
      occurred_at = p_occurred_at,
      category_id = case when p_type = 'transfer' then null else p_category_id end,
      wallet_id = p_wallet_id,
      to_wallet_id = case when p_type = 'transfer' then p_to_wallet_id else null end,
      description = coalesce(btrim(p_description), ''),
      payment_method = coalesce(p_payment_method, 'other'),
      receipt_path = p_receipt_path
  where id = p_id and user_id = v_uid
  returning * into v_tx;

  return v_tx;
end;
$$;

create or replace function public.delete_transaction(p_id uuid)
returns public.transactions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_old public.transactions;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_old from public.transactions
  where id = p_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'TRANSAKSI_TIDAK_DITEMUKAN';
  end if;

  if v_old.type = 'income' then
    update public.wallets
    set current_balance = current_balance - v_old.amount, updated_at = now()
    where id = v_old.wallet_id and user_id = v_uid;
  elsif v_old.type = 'expense' then
    update public.wallets
    set current_balance = current_balance + v_old.amount, updated_at = now()
    where id = v_old.wallet_id and user_id = v_uid;
  else
    update public.wallets
    set current_balance = current_balance + v_old.amount, updated_at = now()
    where id = v_old.wallet_id and user_id = v_uid;
    update public.wallets
    set current_balance = current_balance - v_old.amount, updated_at = now()
    where id = v_old.to_wallet_id and user_id = v_uid;
  end if;

  delete from public.transactions where id = p_id and user_id = v_uid;
  return v_old;
end;
$$;

-- ===========================================================================
-- Rekonsiliasi saldo dompet dari initial_balance + transaksi
-- ===========================================================================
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
        ), 0),
      updated_at = now()
  where w.user_id = v_uid
    and (p_wallet_id is null or w.id = p_wallet_id);

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ===========================================================================
-- Portofolio saham
-- ===========================================================================
create or replace function public.record_portfolio_transaction(
  p_symbol text,
  p_type text,
  p_lots integer,
  p_price_per_share numeric,
  p_fee numeric default 0,
  p_transaction_date date default null,
  p_note text default '',
  p_is_demo boolean default false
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
    user_id, symbol, type, lots, price_per_share, fee, transaction_date, note, is_demo
  )
  values (
    v_uid, v_symbol, p_type, p_lots, round(p_price_per_share, 2), coalesce(p_fee, 0), v_date,
    coalesce(btrim(p_note), ''), coalesce(p_is_demo, false)
  )
  returning * into v_tx;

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
  p_note text default ''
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
  v_symbol text := upper(btrim(p_symbol));
  v_date date := coalesce(p_transaction_date, (now() at time zone 'Asia/Jakarta')::date);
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

  update public.portfolio_transactions
  set symbol = v_symbol,
      type = p_type,
      lots = p_lots,
      price_per_share = round(p_price_per_share, 2),
      fee = coalesce(p_fee, 0),
      transaction_date = v_date,
      note = coalesce(btrim(p_note), '')
  where id = p_id and user_id = v_uid
  returning * into v_tx;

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
  return v_old;
end;
$$;

-- ===========================================================================
-- Kontribusi target tabungan
-- ===========================================================================
create or replace function public.add_goal_contribution(
  p_goal_id uuid,
  p_amount numeric,
  p_contributed_at date default null,
  p_note text default '',
  p_is_demo boolean default false
)
returns public.goal_contributions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_goal public.saving_goals;
  v_row public.goal_contributions;
  v_amount numeric(16,2) := round(p_amount, 2);
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_goal from public.saving_goals
  where id = p_goal_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'TARGET_TIDAK_DITEMUKAN';
  end if;
  if v_goal.status = 'archived' then
    raise exception 'TARGET_DIARSIPKAN';
  end if;
  if p_amount is null or v_amount <= 0 then
    raise exception 'NOMINAL_TIDAK_VALID';
  end if;

  insert into public.goal_contributions (user_id, goal_id, amount, contributed_at, note, is_demo)
  values (
    v_uid, p_goal_id, v_amount,
    coalesce(p_contributed_at, (now() at time zone 'Asia/Jakarta')::date),
    coalesce(btrim(p_note), ''), coalesce(p_is_demo, false)
  )
  returning * into v_row;

  update public.saving_goals g
  set status = case
        when coalesce((select sum(c.amount) from public.goal_contributions c where c.goal_id = g.id), 0) >= g.target_amount
          then 'achieved'
        else 'active'
      end,
      updated_at = now()
  where g.id = p_goal_id and g.user_id = v_uid and g.status <> 'archived';

  return v_row;
end;
$$;

create or replace function public.update_goal_contribution(
  p_id uuid,
  p_amount numeric,
  p_contributed_at date default null,
  p_note text default ''
)
returns public.goal_contributions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_old public.goal_contributions;
  v_row public.goal_contributions;
  v_amount numeric(16,2) := round(p_amount, 2);
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_old from public.goal_contributions
  where id = p_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'KONTRIBUSI_TIDAK_DITEMUKAN';
  end if;
  if p_amount is null or v_amount <= 0 then
    raise exception 'NOMINAL_TIDAK_VALID';
  end if;

  update public.goal_contributions
  set amount = v_amount,
      contributed_at = coalesce(p_contributed_at, v_old.contributed_at),
      note = coalesce(btrim(p_note), '')
  where id = p_id and user_id = v_uid
  returning * into v_row;

  update public.saving_goals g
  set status = case
        when coalesce((select sum(c.amount) from public.goal_contributions c where c.goal_id = g.id), 0) >= g.target_amount
          then 'achieved'
        else 'active'
      end,
      updated_at = now()
  where g.id = v_old.goal_id and g.user_id = v_uid and g.status <> 'archived';

  return v_row;
end;
$$;

create or replace function public.delete_goal_contribution(p_id uuid)
returns public.goal_contributions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_old public.goal_contributions;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_old from public.goal_contributions
  where id = p_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'KONTRIBUSI_TIDAK_DITEMUKAN';
  end if;

  delete from public.goal_contributions where id = p_id and user_id = v_uid;

  update public.saving_goals g
  set status = case
        when coalesce((select sum(c.amount) from public.goal_contributions c where c.goal_id = g.id), 0) >= g.target_amount
          then 'achieved'
        else 'active'
      end,
      updated_at = now()
  where g.id = v_old.goal_id and g.user_id = v_uid and g.status <> 'archived';

  return v_old;
end;
$$;

-- ===========================================================================
-- Cooldown refresh harga manual (1x/60 detik per pengguna)
-- ===========================================================================
create or replace function public.claim_market_refresh(p_cooldown_seconds integer default 60)
returns table (allowed boolean, retry_after integer)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_last timestamptz;
  v_now timestamptz := now();
  v_retry integer;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select l.last_refresh_at into v_last
  from public.market_refresh_locks l
  where l.user_id = v_uid
  for update;

  if v_last is not null and v_now < v_last + make_interval(secs => greatest(p_cooldown_seconds, 0)) then
    v_retry := ceil(extract(epoch from (v_last + make_interval(secs => greatest(p_cooldown_seconds, 0)) - v_now)))::integer;
    return query select false, greatest(v_retry, 1);
    return;
  end if;

  insert into public.market_refresh_locks (user_id, last_refresh_at)
  values (v_uid, v_now)
  on conflict (user_id) do update set last_refresh_at = excluded.last_refresh_at;

  return query select true, 0;
end;
$$;

-- ===========================================================================
-- Snapshot harian (server-only: cron memakai service role)
-- ===========================================================================
create or replace function public.create_daily_snapshots(p_snapshot_date date default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_date date := coalesce(p_snapshot_date, (now() at time zone 'Asia/Jakarta')::date);
  v_count integer := 0;
  v_user record;
  v_wallets numeric(16,2);
  v_assets numeric(16,2);
  v_market numeric(16,2);
  v_cost numeric(16,2);
  v_is_demo boolean;
begin
  for v_user in select id from auth.users loop
    select coalesce(sum(w.current_balance), 0), coalesce(bool_or(w.is_demo), false)
      into v_wallets, v_is_demo
      from public.wallets w
      where w.user_id = v_user.id and not w.is_archived;

    select coalesce(sum(a.current_value), 0)
      into v_assets
      from public.assets a
      where a.user_id = v_user.id and a.current_value is not null;

    select coalesce(sum(h.market_value), 0), coalesce(sum(h.cost_basis), 0)
      into v_market, v_cost
      from public.portfolio_holdings h
      where h.user_id = v_user.id;

    if v_wallets <> 0
       or v_assets <> 0
       or v_market <> 0
       or exists (select 1 from public.transactions t where t.user_id = v_user.id)
       or exists (select 1 from public.assets a where a.user_id = v_user.id)
       or exists (select 1 from public.portfolio_transactions p where p.user_id = v_user.id)
    then
      insert into public.net_worth_snapshots (
        user_id, snapshot_date, wallets_total, assets_total, investments_total, net_worth, is_demo
      )
      values (
        v_user.id, v_date, v_wallets, v_assets, v_market, v_wallets + v_assets + v_market,
        coalesce(v_is_demo, false)
      )
      on conflict (user_id, snapshot_date) do update
      set wallets_total = excluded.wallets_total,
          assets_total = excluded.assets_total,
          investments_total = excluded.investments_total,
          net_worth = excluded.net_worth,
          is_demo = excluded.is_demo;

      v_count := v_count + 1;

      if v_cost > 0
         or v_market <> 0
         or exists (select 1 from public.portfolio_transactions p where p.user_id = v_user.id)
      then
        insert into public.portfolio_snapshots (
          user_id, snapshot_date, market_value, cost_basis, unrealized_pl, is_demo
        )
        values (
          v_user.id, v_date, v_market, v_cost, v_market - v_cost, coalesce(v_is_demo, false)
        )
        on conflict (user_id, snapshot_date) do update
        set market_value = excluded.market_value,
            cost_basis = excluded.cost_basis,
            unrealized_pl = excluded.unrealized_pl,
            is_demo = excluded.is_demo;
      end if;
    end if;
  end loop;

  return v_count;
end;
$$;

-- ===========================================================================
-- Hapus data contoh milik pengguna (is_demo = true)
-- ===========================================================================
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

-- ===========================================================================
-- Hak eksekusi fungsi
-- ===========================================================================
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.sync_asset_latest_valuation() from public, anon, authenticated;

revoke execute on function public.create_transaction(text, numeric, timestamptz, uuid, uuid, uuid, text, text, text, text, boolean) from public, anon;
grant execute on function public.create_transaction(text, numeric, timestamptz, uuid, uuid, uuid, text, text, text, text, boolean) to authenticated, service_role;

revoke execute on function public.create_transfer(numeric, timestamptz, uuid, uuid, text, text, text, boolean) from public, anon;
grant execute on function public.create_transfer(numeric, timestamptz, uuid, uuid, text, text, text, boolean) to authenticated, service_role;

revoke execute on function public.update_transaction(uuid, text, numeric, timestamptz, uuid, uuid, uuid, text, text, text) from public, anon;
grant execute on function public.update_transaction(uuid, text, numeric, timestamptz, uuid, uuid, uuid, text, text, text) to authenticated, service_role;

revoke execute on function public.delete_transaction(uuid) from public, anon;
grant execute on function public.delete_transaction(uuid) to authenticated, service_role;

revoke execute on function public.reconcile_wallet_balances(uuid) from public, anon;
grant execute on function public.reconcile_wallet_balances(uuid) to authenticated, service_role;

revoke execute on function public.record_portfolio_transaction(text, text, integer, numeric, numeric, date, text, boolean) from public, anon;
grant execute on function public.record_portfolio_transaction(text, text, integer, numeric, numeric, date, text, boolean) to authenticated, service_role;

revoke execute on function public.update_portfolio_transaction(uuid, text, text, integer, numeric, numeric, date, text) from public, anon;
grant execute on function public.update_portfolio_transaction(uuid, text, text, integer, numeric, numeric, date, text) to authenticated, service_role;

revoke execute on function public.delete_portfolio_transaction(uuid) from public, anon;
grant execute on function public.delete_portfolio_transaction(uuid) to authenticated, service_role;

revoke execute on function public.add_goal_contribution(uuid, numeric, date, text, boolean) from public, anon;
grant execute on function public.add_goal_contribution(uuid, numeric, date, text, boolean) to authenticated, service_role;

revoke execute on function public.update_goal_contribution(uuid, numeric, date, text) from public, anon;
grant execute on function public.update_goal_contribution(uuid, numeric, date, text) to authenticated, service_role;

revoke execute on function public.delete_goal_contribution(uuid) from public, anon;
grant execute on function public.delete_goal_contribution(uuid) to authenticated, service_role;

revoke execute on function public.claim_market_refresh(integer) from public, anon;
grant execute on function public.claim_market_refresh(integer) to authenticated, service_role;

revoke execute on function public.create_daily_snapshots(date) from public, anon, authenticated;
grant execute on function public.create_daily_snapshots(date) to service_role;

revoke execute on function public.clear_demo_data() from public, anon;
grant execute on function public.clear_demo_data() to authenticated, service_role;
