-- PantauDuit - transaksi transfer dari bot Telegram (service role, atomik)
create or replace function public.telegram_create_transfer(
  p_user_id uuid,
  p_amount numeric,
  p_occurred_at timestamptz,
  p_from_wallet_id uuid,
  p_to_wallet_id uuid,
  p_description text default '',
  p_payment_method text default 'other',
  p_idempotency_key text default null
)
returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tx public.transactions;
  v_from public.wallets;
  v_to public.wallets;
  v_amount numeric(16,2) := round(p_amount, 2);
  v_demo boolean := false;
begin
  if p_user_id is null then
    raise exception 'USER_TIDAK_VALID';
  end if;

  if p_idempotency_key is not null then
    select * into v_tx from public.transactions
    where user_id = p_user_id and idempotency_key = p_idempotency_key;
    if found then
      return v_tx;
    end if;
  end if;

  if v_amount is null or v_amount <= 0 then
    raise exception 'NOMINAL_TIDAK_VALID';
  end if;
  if p_occurred_at is null then
    raise exception 'TANGGAL_WAJIB_DIISI';
  end if;
  if p_from_wallet_id is null or p_to_wallet_id is null or p_from_wallet_id = p_to_wallet_id then
    raise exception 'DOMPET_TIDAK_VALID';
  end if;

  select * into v_from from public.wallets
  where id = p_from_wallet_id and user_id = p_user_id;
  if not found then
    raise exception 'DOMPET_TIDAK_DITEMUKAN';
  end if;
  select * into v_to from public.wallets
  where id = p_to_wallet_id and user_id = p_user_id;
  if not found then
    raise exception 'DOMPET_TIDAK_DITEMUKAN';
  end if;
  if v_from.is_archived or v_to.is_archived then
    raise exception 'DOMPET_DIARSIPKAN';
  end if;
  if v_from.current_balance < v_amount then
    raise exception 'SALDO_TIDAK_CUKUP';
  end if;

  select coalesce(bool_or(is_demo), false) and not coalesce(bool_or(not is_demo), false)
  into v_demo
  from (
    select is_demo from public.wallets where user_id = p_user_id
    union all
    select is_demo from public.transactions where user_id = p_user_id
  ) t;

  insert into public.transactions (
    user_id, type, amount, occurred_at, category_id, wallet_id, to_wallet_id,
    description, payment_method, idempotency_key, is_demo
  )
  values (
    p_user_id, 'transfer', v_amount, p_occurred_at, null, p_from_wallet_id, p_to_wallet_id,
    coalesce(p_description, ''), p_payment_method, p_idempotency_key, v_demo
  )
  returning * into v_tx;

  update public.wallets
  set current_balance = current_balance - v_amount,
      updated_at = now()
  where id = p_from_wallet_id and user_id = p_user_id;

  update public.wallets
  set current_balance = current_balance + v_amount,
      updated_at = now()
  where id = p_to_wallet_id and user_id = p_user_id;

  return v_tx;
end;
$$;

revoke execute on function public.telegram_create_transfer(uuid, numeric, timestamptz, uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.telegram_create_transfer(uuid, numeric, timestamptz, uuid, uuid, text, text, text) to service_role;
