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
