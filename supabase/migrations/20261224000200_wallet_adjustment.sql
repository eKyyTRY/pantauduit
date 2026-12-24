-- ---------------------------------------------------------------------------
-- 013: penyesuaian saldo dompet (mis. "ubah saldo" lewat AI/Telegram)
-- ---------------------------------------------------------------------------
alter table public.wallets
  add column if not exists balance_adjustment numeric(16,2) not null default 0;

-- Rekonsiliasi saldo dompet memperhitungkan penyesuaian saldo dan transaksi saham.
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
        + w.balance_adjustment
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
          + w.balance_adjustment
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
