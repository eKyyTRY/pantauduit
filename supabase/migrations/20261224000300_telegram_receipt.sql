-- ---------------------------------------------------------------------------
-- 014: konfirmasi foto struk/mutasi lewat bot Telegram
-- ---------------------------------------------------------------------------
create table if not exists public.telegram_receipt_drafts (
  chat_id bigint primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  draft jsonb not null,
  receipt_path text not null,
  receipt_name text,
  status text not null default 'pending' check (status in ('pending', 'editing')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '15 minutes'
);

create index if not exists telegram_receipt_drafts_expires_idx
  on public.telegram_receipt_drafts (expires_at);

alter table public.telegram_receipt_drafts enable row level security;
revoke all on table public.telegram_receipt_drafts from public, anon, authenticated;
grant select, insert, update, delete on table public.telegram_receipt_drafts to service_role;

-- Simpan transaksi dari bot (service role) atas nama pengguna tertentu.
create or replace function public.telegram_create_transaction(
  p_user_id uuid,
  p_type text,
  p_amount numeric,
  p_occurred_at timestamptz,
  p_wallet_id uuid,
  p_category_id uuid default null,
  p_description text default '',
  p_payment_method text default 'other',
  p_receipt_path text default null,
  p_idempotency_key text default null
)
returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tx public.transactions;
  v_wallet public.wallets;
  v_category public.categories;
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

  if p_type is null or p_type not in ('income', 'expense') then
    raise exception 'TIPE_TRANSAKSI_TIDAK_VALID';
  end if;
  if p_amount is null or v_amount <= 0 then
    raise exception 'NOMINAL_TIDAK_VALID';
  end if;
  if p_occurred_at is null then
    raise exception 'TANGGAL_WAJIB_DIISI';
  end if;

  select * into v_wallet from public.wallets
  where id = p_wallet_id and user_id = p_user_id;
  if not found then
    raise exception 'DOMPET_TIDAK_DITEMUKAN';
  end if;
  if v_wallet.is_archived then
    raise exception 'DOMPET_DIARSIPKAN';
  end if;

  select * into v_category from public.categories
  where id = p_category_id and user_id = p_user_id;
  if not found then
    raise exception 'KATEGORI_TIDAK_DITEMUKAN';
  end if;
  if v_category.type <> p_type then
    raise exception 'KATEGORI_TIDAK_SESUAI_TIPE';
  end if;
  if v_category.is_archived then
    raise exception 'KATEGORI_DIARSIPKAN';
  end if;

  if p_type = 'expense' and v_wallet.current_balance < v_amount then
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
    description, payment_method, receipt_path, idempotency_key, is_demo
  )
  values (
    p_user_id, p_type, v_amount, p_occurred_at, p_category_id, p_wallet_id, null,
    left(coalesce(btrim(p_description), ''), 500),
    coalesce(p_payment_method, 'other'),
    p_receipt_path,
    p_idempotency_key,
    coalesce(v_demo, false)
  )
  returning * into v_tx;

  if p_type = 'income' then
    update public.wallets
    set current_balance = current_balance + v_amount, updated_at = now()
    where id = p_wallet_id and user_id = p_user_id;
  else
    update public.wallets
    set current_balance = current_balance - v_amount, updated_at = now()
    where id = p_wallet_id and user_id = p_user_id;
  end if;

  return v_tx;
exception
  when unique_violation then
    if p_idempotency_key is not null then
      select * into v_tx from public.transactions
      where user_id = p_user_id and idempotency_key = p_idempotency_key;
      if found then
        return v_tx;
      end if;
    end if;
    raise;
end;
$$;

revoke execute on function public.telegram_create_transaction(uuid, text, numeric, timestamptz, uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.telegram_create_transaction(uuid, text, numeric, timestamptz, uuid, uuid, text, text, text, text) to service_role;

-- Ubah saldo dompet dari bot (service role) memakai balance_adjustment.
create or replace function public.telegram_set_wallet_balance(
  p_user_id uuid,
  p_wallet_id uuid,
  p_target numeric
)
returns public.wallets
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet public.wallets;
  v_target numeric(16,2) := round(p_target, 2);
begin
  if p_user_id is null then
    raise exception 'USER_TIDAK_VALID';
  end if;
  if p_target is null or v_target < 0 then
    raise exception 'SALDO_TIDAK_VALID';
  end if;
  select * into v_wallet from public.wallets
  where id = p_wallet_id and user_id = p_user_id;
  if not found then
    raise exception 'DOMPET_TIDAK_DITEMUKAN';
  end if;

  update public.wallets
  set balance_adjustment = coalesce(balance_adjustment, 0) + (v_target - current_balance),
      current_balance = v_target,
      updated_at = now()
  where id = p_wallet_id and user_id = p_user_id
  returning * into v_wallet;

  return v_wallet;
end;
$$;

revoke execute on function public.telegram_set_wallet_balance(uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function public.telegram_set_wallet_balance(uuid, uuid, numeric) to service_role;
