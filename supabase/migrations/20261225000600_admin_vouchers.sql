-- PantauDuit - admin platform, voucher langganan, dan audit log admin.
-- Semua tabel admin hanya dapat diakses service role lewat server action/route yang sudah memverifikasi admin.

-- ---------------------------------------------------------------------------
-- Admin platform
-- ---------------------------------------------------------------------------
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
revoke all on table public.admin_users from anon, authenticated;
grant select on table public.admin_users to service_role;

insert into public.admin_users (user_id, note)
select id, 'Admin utama'
from auth.users
where lower(email) = lower('uari65821@gmail.com')
on conflict (user_id) do nothing;

-- ---------------------------------------------------------------------------
-- Audit log admin (append-only)
-- ---------------------------------------------------------------------------
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null,
  admin_email text,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_logs_created_at_idx on public.admin_audit_logs (created_at desc);
create index if not exists admin_audit_logs_admin_user_id_idx on public.admin_audit_logs (admin_user_id);

alter table public.admin_audit_logs enable row level security;
revoke all on table public.admin_audit_logs from anon, authenticated;
grant select, insert on table public.admin_audit_logs to service_role;

create or replace function public.prevent_admin_audit_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Audit log admin tidak dapat diubah atau dihapus.';
end;
$$;

drop trigger if exists admin_audit_logs_immutable on public.admin_audit_logs;
create trigger admin_audit_logs_immutable
  before update or delete on public.admin_audit_logs
  for each row execute function public.prevent_admin_audit_mutation();

-- ---------------------------------------------------------------------------
-- Voucher langganan
-- ---------------------------------------------------------------------------
create table if not exists public.vouchers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text,
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  discount_value integer not null check (discount_value > 0),
  applies_to_plan text check (applies_to_plan is null or applies_to_plan in ('catat', 'pantau', 'bareng')),
  applies_to_cycle text check (applies_to_cycle is null or applies_to_cycle in ('monthly', 'yearly')),
  max_uses integer check (max_uses is null or max_uses > 0),
  max_uses_per_user integer not null default 1 check (max_uses_per_user > 0),
  valid_from timestamptz,
  valid_until timestamptz,
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vouchers_percent_max_check check (discount_type <> 'percent' or discount_value <= 100),
  constraint vouchers_window_check check (valid_until is null or valid_from is null or valid_until > valid_from)
);

create index if not exists vouchers_is_active_idx on public.vouchers (is_active);
create index if not exists vouchers_code_upper_idx on public.vouchers (upper(code));

drop trigger if exists vouchers_set_updated_at on public.vouchers;
create trigger vouchers_set_updated_at
  before update on public.vouchers
  for each row execute function public.set_updated_at();

alter table public.vouchers enable row level security;
revoke all on table public.vouchers from anon, authenticated;
grant all on table public.vouchers to service_role;

create table if not exists public.voucher_redemptions (
  id uuid primary key default gen_random_uuid(),
  voucher_id uuid not null references public.vouchers(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid not null unique references public.payment_orders(id) on delete cascade,
  discount_amount integer not null check (discount_amount >= 0),
  status text not null default 'reserved' check (status in ('reserved', 'redeemed', 'released')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  redeemed_at timestamptz
);

create index if not exists voucher_redemptions_voucher_id_idx on public.voucher_redemptions (voucher_id);
create index if not exists voucher_redemptions_user_id_idx on public.voucher_redemptions (user_id);
create index if not exists voucher_redemptions_status_idx on public.voucher_redemptions (status);

drop trigger if exists voucher_redemptions_set_updated_at on public.voucher_redemptions;
create trigger voucher_redemptions_set_updated_at
  before update on public.voucher_redemptions
  for each row execute function public.set_updated_at();

alter table public.voucher_redemptions enable row level security;
revoke all on table public.voucher_redemptions from anon, authenticated;
grant all on table public.voucher_redemptions to service_role;

-- ---------------------------------------------------------------------------
-- Payment orders: dukungan voucher dan nominal 0 untuk voucher 100%
-- ---------------------------------------------------------------------------
alter table public.payment_orders
  add column if not exists original_amount integer,
  add column if not exists discount_amount integer not null default 0,
  add column if not exists voucher_id uuid references public.vouchers(id) on delete set null,
  add column if not exists voucher_code text;

update public.payment_orders
set original_amount = amount
where original_amount is null;

alter table public.payment_orders drop constraint if exists payment_orders_amount_check;
alter table public.payment_orders
  add constraint payment_orders_amount_check check (amount >= 0);

alter table public.payment_orders drop constraint if exists payment_orders_discount_amount_check;
alter table public.payment_orders
  add constraint payment_orders_discount_amount_check check (discount_amount >= 0);

alter table public.payment_orders drop constraint if exists payment_orders_amount_discount_check;
alter table public.payment_orders
  add constraint payment_orders_amount_discount_check
  check (original_amount is null or amount = original_amount - discount_amount);

-- ---------------------------------------------------------------------------
-- RPC voucher (khusus service role)
-- ---------------------------------------------------------------------------
create or replace function public.claim_voucher(
  p_code text,
  p_user_id uuid,
  p_plan_code text,
  p_billing_cycle text,
  p_original_amount integer,
  p_order_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_voucher public.vouchers%rowtype;
  v_discount integer := 0;
  v_used integer := 0;
  v_user_used integer := 0;
  v_order public.payment_orders%rowtype;
begin
  if v_code = '' then
    return jsonb_build_object('ok', false, 'error', 'Kode voucher wajib diisi.');
  end if;
  if p_original_amount is null or p_original_amount <= 0 then
    return jsonb_build_object('ok', false, 'error', 'Nominal paket tidak valid.');
  end if;

  select * into v_order
  from public.payment_orders
  where id = p_order_id
  for update;
  if not found or v_order.user_id <> p_user_id or v_order.status <> 'pending' then
    return jsonb_build_object('ok', false, 'error', 'Pesanan tidak dapat memakai voucher.');
  end if;
  if exists (select 1 from public.voucher_redemptions where order_id = p_order_id) then
    return jsonb_build_object('ok', false, 'error', 'Pesanan ini sudah memakai voucher.');
  end if;

  select * into v_voucher
  from public.vouchers
  where code = v_code
  for update;
  if not found or not v_voucher.is_active then
    return jsonb_build_object('ok', false, 'error', 'Kode voucher tidak ditemukan atau tidak aktif.');
  end if;

  if (v_voucher.valid_from is not null and now() < v_voucher.valid_from)
    or (v_voucher.valid_until is not null and now() > v_voucher.valid_until) then
    return jsonb_build_object('ok', false, 'error', 'Voucher sudah tidak berlaku.');
  end if;

  if v_voucher.applies_to_plan is not null and v_voucher.applies_to_plan <> p_plan_code then
    return jsonb_build_object('ok', false, 'error', 'Voucher tidak berlaku untuk paket ini.');
  end if;
  if v_voucher.applies_to_cycle is not null and v_voucher.applies_to_cycle <> p_billing_cycle then
    return jsonb_build_object('ok', false, 'error', 'Voucher tidak berlaku untuk siklus pembayaran ini.');
  end if;

  select count(*) into v_used
  from public.voucher_redemptions
  where voucher_id = v_voucher.id and status in ('reserved', 'redeemed');
  if v_voucher.max_uses is not null and v_used >= v_voucher.max_uses then
    return jsonb_build_object('ok', false, 'error', 'Kuota voucher sudah habis.');
  end if;

  select count(*) into v_user_used
  from public.voucher_redemptions
  where voucher_id = v_voucher.id
    and user_id = p_user_id
    and status in ('reserved', 'redeemed');
  if v_user_used >= v_voucher.max_uses_per_user then
    return jsonb_build_object('ok', false, 'error', 'Kamu sudah pernah memakai voucher ini.');
  end if;

  if v_voucher.discount_type = 'percent' then
    v_discount := floor((p_original_amount::numeric * v_voucher.discount_value) / 100)::integer;
  else
    v_discount := least(v_voucher.discount_value, p_original_amount);
  end if;
  v_discount := least(greatest(v_discount, 0), p_original_amount);
  if v_discount <= 0 then
    return jsonb_build_object('ok', false, 'error', 'Voucher tidak memberikan potongan untuk pesanan ini.');
  end if;

  insert into public.voucher_redemptions (voucher_id, user_id, order_id, discount_amount, status)
  values (v_voucher.id, p_user_id, p_order_id, v_discount, 'reserved');

  update public.payment_orders
  set voucher_id = v_voucher.id,
      voucher_code = v_voucher.code,
      original_amount = p_original_amount,
      discount_amount = v_discount,
      amount = p_original_amount - v_discount
  where id = p_order_id;

  return jsonb_build_object(
    'ok', true,
    'voucher_id', v_voucher.id,
    'voucher_code', v_voucher.code,
    'discount_amount', v_discount,
    'amount', p_original_amount - v_discount
  );
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'Pesanan ini sudah memakai voucher.');
  when others then
    return jsonb_build_object('ok', false, 'error', 'Voucher gagal diterapkan. Coba lagi.');
end;
$$;

create or replace function public.confirm_voucher_redemption(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.voucher_redemptions
  set status = 'redeemed', redeemed_at = coalesce(redeemed_at, now())
  where order_id = p_order_id and status = 'reserved';
end;
$$;

create or replace function public.release_voucher_redemption(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.voucher_redemptions
  set status = 'released'
  where order_id = p_order_id and status = 'reserved';
end;
$$;

revoke all on function public.claim_voucher(text, uuid, text, text, integer, uuid) from public, anon, authenticated;
grant execute on function public.claim_voucher(text, uuid, text, text, integer, uuid) to service_role;

revoke all on function public.confirm_voucher_redemption(uuid) from public, anon, authenticated;
grant execute on function public.confirm_voucher_redemption(uuid) to service_role;

revoke all on function public.release_voucher_redemption(uuid) from public, anon, authenticated;
grant execute on function public.release_voucher_redemption(uuid) to service_role;
