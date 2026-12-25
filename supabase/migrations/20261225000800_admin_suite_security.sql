-- PantauDuit - perluasan panel admin: peran admin, 2FA, catatan pengguna,
-- voucher khusus pengguna, feature flag, refund, template notifikasi, dan audit.

-- ---------------------------------------------------------------------------
-- Admin: peran, status aktif, kewajiban 2FA
-- ---------------------------------------------------------------------------
alter table public.admin_users
  add column if not exists role text not null default 'support',
  add column if not exists mfa_required boolean not null default false,
  add column if not exists is_active boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();

alter table public.admin_users drop constraint if exists admin_users_role_check;
alter table public.admin_users
  add constraint admin_users_role_check check (role in ('super_admin', 'support'));

-- Admin yang sudah ada sebelum migrasi ini menjadi super admin.
update public.admin_users set role = 'super_admin' where role is null or role = 'support';

drop trigger if exists admin_users_set_updated_at on public.admin_users;
create trigger admin_users_set_updated_at
  before update on public.admin_users
  for each row execute function public.set_updated_at();

revoke all on table public.admin_users from anon, authenticated;
grant select, insert, update, delete on table public.admin_users to service_role;

-- ---------------------------------------------------------------------------
-- Index audit log untuk pencarian dan filter
-- ---------------------------------------------------------------------------
create index if not exists admin_audit_logs_action_idx on public.admin_audit_logs (action);
create index if not exists admin_audit_logs_target_id_idx on public.admin_audit_logs (target_id);
create index if not exists admin_audit_logs_admin_email_idx on public.admin_audit_logs (lower(admin_email));

-- ---------------------------------------------------------------------------
-- Catatan internal admin tentang pengguna
-- ---------------------------------------------------------------------------
create table if not exists public.user_admin_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  note text not null check (char_length(note) between 1 and 1000),
  created_by uuid,
  created_by_email text,
  created_at timestamptz not null default now()
);

create index if not exists user_admin_notes_user_id_idx on public.user_admin_notes (user_id, created_at desc);

alter table public.user_admin_notes enable row level security;
revoke all on table public.user_admin_notes from anon, authenticated;
grant select, insert, delete on table public.user_admin_notes to service_role;

-- ---------------------------------------------------------------------------
-- Voucher khusus pengguna tertentu
-- ---------------------------------------------------------------------------
alter table public.vouchers
  add column if not exists assigned_user_id uuid references auth.users(id) on delete set null;

create index if not exists vouchers_assigned_user_id_idx on public.vouchers (assigned_user_id);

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

  if v_voucher.assigned_user_id is not null and v_voucher.assigned_user_id <> p_user_id then
    return jsonb_build_object('ok', false, 'error', 'Voucher ini tidak berlaku untuk akunmu.');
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

revoke all on function public.claim_voucher(text, uuid, text, text, integer, uuid) from public, anon, authenticated;
grant execute on function public.claim_voucher(text, uuid, text, text, integer, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Feature flag (kontrol operasional tanpa deploy)
-- ---------------------------------------------------------------------------
create table if not exists public.feature_flags (
  key text primary key,
  name text not null,
  description text,
  is_enabled boolean not null default true,
  updated_by uuid,
  updated_at timestamptz not null default now()
);

insert into public.feature_flags (key, name, description, is_enabled)
values
  ('telegram_bot', 'Bot Telegram', 'Mengizinkan akses bot Telegram untuk paket berbayar.', true),
  ('ai_assistant', 'AI Assistant', 'Mengizinkan chat AI, scan struk, dan insight anomali.', true),
  ('voucher_checkout', 'Voucher checkout', 'Mengizinkan penerapan kode voucher saat checkout.', true)
on conflict (key) do nothing;

drop trigger if exists feature_flags_set_updated_at on public.feature_flags;
create trigger feature_flags_set_updated_at
  before update on public.feature_flags
  for each row execute function public.set_updated_at();

alter table public.feature_flags enable row level security;
revoke all on table public.feature_flags from anon, authenticated;
grant select, insert, update on table public.feature_flags to service_role;

-- ---------------------------------------------------------------------------
-- Refund pesanan pembayaran
-- ---------------------------------------------------------------------------
alter table public.payment_orders
  add column if not exists refunded_at timestamptz,
  add column if not exists refund_reason text;

alter table public.payment_orders drop constraint if exists payment_orders_status_check;
alter table public.payment_orders
  add constraint payment_orders_status_check
  check (status in ('pending', 'paid', 'failed', 'expired', 'canceled', 'refunded'));

-- ---------------------------------------------------------------------------
-- Template notifikasi admin
-- ---------------------------------------------------------------------------
create table if not exists public.notification_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  title text not null,
  body text not null,
  severity text not null default 'info' check (severity in ('info', 'success', 'warning')),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists notification_templates_set_updated_at on public.notification_templates;
create trigger notification_templates_set_updated_at
  before update on public.notification_templates
  for each row execute function public.set_updated_at();

alter table public.notification_templates enable row level security;
revoke all on table public.notification_templates from anon, authenticated;
grant select, insert, update, delete on table public.notification_templates to service_role;
