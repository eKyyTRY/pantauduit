-- PantauDuit - Ruang Bersama (keuangan kolaboratif)
-- Workspace terpisah dari keuangan pribadi. Semua akses memakai auth.uid() dan
-- keanggotaan aktif di workspace_members. Tidak ada user_id dari client.

-- ---------------------------------------------------------------------------
-- Tabel
-- ---------------------------------------------------------------------------
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  kind text not null default 'other' check (kind in ('family', 'class', 'couple', 'other')),
  owner_id uuid not null references auth.users(id) on delete cascade,
  require_approval boolean not null default false,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workspaces_owner_idx on public.workspaces (owner_id);
create trigger workspaces_set_updated_at
before update on public.workspaces
for each row execute function public.set_updated_at();

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member', 'viewer')),
  display_name text not null default 'Anggota',
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index if not exists workspace_members_user_idx on public.workspace_members (user_id);
create unique index if not exists workspace_members_one_owner_idx
  on public.workspace_members (workspace_id) where role = 'owner';
create trigger workspace_members_set_updated_at
before update on public.workspace_members
for each row execute function public.set_updated_at();

create table if not exists public.workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  token_hash text not null unique,
  role text not null default 'member' check (role in ('admin', 'member', 'viewer')),
  expires_at timestamptz not null,
  max_uses integer check (max_uses is null or max_uses > 0),
  used_count integer not null default 0 check (used_count >= 0),
  created_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists workspace_invites_workspace_idx
  on public.workspace_invites (workspace_id, created_at desc);

create table if not exists public.workspace_wallets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  type text not null check (type in ('bank', 'ewallet', 'cash', 'marketplace', 'investment', 'other')),
  institution text,
  initial_balance numeric(16,2) not null default 0 check (initial_balance >= 0),
  current_balance numeric(16,2) not null default 0,
  currency text not null default 'IDR' check (currency = 'IDR'),
  color text not null default '#10B981',
  icon text not null default 'wallet',
  is_default boolean not null default false,
  is_archived boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workspace_wallets_workspace_archived_idx
  on public.workspace_wallets (workspace_id, is_archived);
create unique index if not exists workspace_wallets_one_default_idx
  on public.workspace_wallets (workspace_id) where is_default and not is_archived;
create unique index if not exists workspace_wallets_name_active_idx
  on public.workspace_wallets (workspace_id, lower(btrim(name))) where not is_archived;
create trigger workspace_wallets_set_updated_at
before update on public.workspace_wallets
for each row execute function public.set_updated_at();

create table if not exists public.workspace_categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  type text not null check (type in ('income', 'expense')),
  icon text not null default 'circle-ellipsis',
  color text not null default '#94A3B8',
  is_default boolean not null default false,
  is_archived boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workspace_categories_workspace_type_idx
  on public.workspace_categories (workspace_id, type, is_archived);
create unique index if not exists workspace_categories_name_active_idx
  on public.workspace_categories (workspace_id, type, lower(btrim(name))) where not is_archived;
create trigger workspace_categories_set_updated_at
before update on public.workspace_categories
for each row execute function public.set_updated_at();

create table if not exists public.workspace_transactions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  type text not null check (type in ('income', 'expense', 'transfer')),
  amount numeric(16,2) not null check (amount > 0),
  occurred_at timestamptz not null default now(),
  category_id uuid references public.workspace_categories(id) on delete restrict,
  wallet_id uuid not null references public.workspace_wallets(id) on delete restrict,
  to_wallet_id uuid references public.workspace_wallets(id) on delete restrict,
  description text not null default '' check (char_length(description) <= 500),
  payment_method text not null default 'other'
    check (payment_method in ('cash', 'debit', 'credit', 'bank_transfer', 'ewallet', 'qris', 'other')),
  status text not null default 'approved' check (status in ('approved', 'pending', 'rejected')),
  created_by uuid references auth.users(id) on delete set null,
  created_by_name text not null default '',
  idempotency_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workspace_transactions_transfer_fields
    check (type <> 'transfer' or (to_wallet_id is not null and to_wallet_id <> wallet_id)),
  constraint workspace_transactions_category_required
    check (type = 'transfer' or category_id is not null),
  constraint workspace_transactions_transfer_no_category
    check (type <> 'transfer' or category_id is null)
);

create unique index if not exists workspace_transactions_idempotency_idx
  on public.workspace_transactions (workspace_id, idempotency_key) where idempotency_key is not null;
create index if not exists workspace_transactions_workspace_occurred_idx
  on public.workspace_transactions (workspace_id, occurred_at desc);
create index if not exists workspace_transactions_wallet_occurred_idx
  on public.workspace_transactions (workspace_id, wallet_id, occurred_at desc);
create index if not exists workspace_transactions_status_idx
  on public.workspace_transactions (workspace_id, status);
create trigger workspace_transactions_set_updated_at
before update on public.workspace_transactions
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Helper keanggotaan (security definer agar tidak rekursi RLS)
-- ---------------------------------------------------------------------------
create or replace function public.workspace_role(p_workspace_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select wm.role
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id
    and wm.user_id = auth.uid()
  limit 1;
$$;

create or replace function public.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = auth.uid()
  );
$$;

create or replace function public.can_manage_workspace(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.workspace_role(p_workspace_id) in ('owner', 'admin'), false);
$$;

-- ---------------------------------------------------------------------------
-- RLS: baca hanya untuk anggota; tulis hanya lewat RPC security definer
-- ---------------------------------------------------------------------------
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invites enable row level security;
alter table public.workspace_wallets enable row level security;
alter table public.workspace_categories enable row level security;
alter table public.workspace_transactions enable row level security;

drop policy if exists "workspaces_select_member" on public.workspaces;
create policy "workspaces_select_member" on public.workspaces
  for select to authenticated
  using (public.is_workspace_member(id));

drop policy if exists "workspace_members_select_member" on public.workspace_members;
create policy "workspace_members_select_member" on public.workspace_members
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "workspace_invites_select_manager" on public.workspace_invites;
create policy "workspace_invites_select_manager" on public.workspace_invites
  for select to authenticated
  using (public.can_manage_workspace(workspace_id));

drop policy if exists "workspace_wallets_select_member" on public.workspace_wallets;
create policy "workspace_wallets_select_member" on public.workspace_wallets
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "workspace_categories_select_member" on public.workspace_categories;
create policy "workspace_categories_select_member" on public.workspace_categories
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "workspace_transactions_select_member" on public.workspace_transactions;
create policy "workspace_transactions_select_member" on public.workspace_transactions
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

-- ---------------------------------------------------------------------------
-- Internal: efek transaksi ke saldo dompet workspace (sign 1 = apply, -1 = reverse)
-- ---------------------------------------------------------------------------
create or replace function public.apply_workspace_transaction_effect(
  p_type text,
  p_amount numeric,
  p_wallet_id uuid,
  p_to_wallet_id uuid,
  p_sign integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_type = 'income' then
    update public.workspace_wallets
    set current_balance = current_balance + (p_sign * p_amount), updated_at = now()
    where id = p_wallet_id;
  elsif p_type = 'expense' then
    update public.workspace_wallets
    set current_balance = current_balance - (p_sign * p_amount), updated_at = now()
    where id = p_wallet_id;
  else
    update public.workspace_wallets
    set current_balance = current_balance - (p_sign * p_amount), updated_at = now()
    where id = p_wallet_id;
    update public.workspace_wallets
    set current_balance = current_balance + (p_sign * p_amount), updated_at = now()
    where id = p_to_wallet_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Workspace
-- ---------------------------------------------------------------------------
create or replace function public.create_workspace(
  p_name text,
  p_kind text default 'other',
  p_require_approval boolean default false
)
returns public.workspaces
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ws public.workspaces;
  v_name text := btrim(coalesce(p_name, ''));
  v_display text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'NAMA_RUANG_TIDAK_VALID';
  end if;
  if p_kind is null or p_kind not in ('family', 'class', 'couple', 'other') then
    raise exception 'TIPE_RUANG_TIDAK_VALID';
  end if;

  select coalesce(nullif(btrim(p.full_name), ''), 'Pemilik')
  into v_display
  from public.profiles p
  where p.id = v_uid;
  if v_display is null then
    v_display := 'Pemilik';
  end if;

  insert into public.workspaces (name, kind, owner_id, require_approval)
  values (v_name, p_kind, v_uid, coalesce(p_require_approval, false))
  returning * into v_ws;

  insert into public.workspace_members (workspace_id, user_id, role, display_name)
  values (v_ws.id, v_uid, 'owner', v_display);

  insert into public.workspace_categories (workspace_id, name, type, icon, color, is_default, sort_order)
  values
    (v_ws.id, 'Iuran', 'income', 'wallet', '#10B981', true, 0),
    (v_ws.id, 'Sumbangan', 'income', 'gift', '#3B82F6', true, 1),
    (v_ws.id, 'Pemasukan Lainnya', 'income', 'plus-circle', '#94A3B8', true, 2),
    (v_ws.id, 'Makanan & Minuman', 'expense', 'utensils', '#F59E0B', true, 0),
    (v_ws.id, 'Transportasi', 'expense', 'bus', '#3B82F6', true, 1),
    (v_ws.id, 'Kebutuhan Rumah Tangga', 'expense', 'home', '#10B981', true, 2),
    (v_ws.id, 'Tagihan', 'expense', 'receipt', '#F43F5E', true, 3),
    (v_ws.id, 'Pendidikan', 'expense', 'graduation-cap', '#8B5CF6', true, 4),
    (v_ws.id, 'Hiburan', 'expense', 'clapperboard', '#06B6D4', true, 5),
    (v_ws.id, 'Kesehatan', 'expense', 'heart-pulse', '#84CC16', true, 6),
    (v_ws.id, 'Belanja', 'expense', 'shopping-bag', '#FB923C', true, 7),
    (v_ws.id, 'Pengeluaran Lainnya', 'expense', 'circle-ellipsis', '#94A3B8', true, 8);

  insert into public.workspace_wallets (
    workspace_id, name, type, initial_balance, current_balance, color, icon, is_default, created_by
  )
  values (v_ws.id, 'Kas Utama', 'cash', 0, 0, '#10B981', 'wallet', true, v_uid);

  return v_ws;
end;
$$;

create or replace function public.update_workspace(
  p_id uuid,
  p_name text,
  p_kind text,
  p_require_approval boolean
)
returns public.workspaces
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ws public.workspaces;
  v_name text := btrim(coalesce(p_name, ''));
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if not public.can_manage_workspace(p_id) then
    raise exception 'AKSES_DITOLAK';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'NAMA_RUANG_TIDAK_VALID';
  end if;
  if p_kind is null or p_kind not in ('family', 'class', 'couple', 'other') then
    raise exception 'TIPE_RUANG_TIDAK_VALID';
  end if;

  select * into v_ws from public.workspaces where id = p_id for update;
  if not found then
    raise exception 'RUANG_TIDAK_DITEMUKAN';
  end if;
  if v_ws.is_archived then
    raise exception 'RUANG_DIARSIPKAN';
  end if;

  update public.workspaces
  set name = v_name,
      kind = p_kind,
      require_approval = coalesce(p_require_approval, require_approval)
  where id = p_id
  returning * into v_ws;

  return v_ws;
end;
$$;

create or replace function public.archive_workspace(p_id uuid, p_archived boolean)
returns public.workspaces
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ws public.workspaces;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if public.workspace_role(p_id) <> 'owner' then
    raise exception 'AKSES_DITOLAK';
  end if;
  select * into v_ws from public.workspaces where id = p_id for update;
  if not found then
    raise exception 'RUANG_TIDAK_DITEMUKAN';
  end if;
  update public.workspaces
  set is_archived = coalesce(p_archived, false)
  where id = p_id
  returning * into v_ws;
  return v_ws;
end;
$$;

-- ---------------------------------------------------------------------------
-- Undangan
-- ---------------------------------------------------------------------------
create or replace function public.create_workspace_invite(
  p_workspace_id uuid,
  p_role text default 'member',
  p_expires_at timestamptz default null,
  p_max_uses integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ws public.workspaces;
  v_token text;
  v_hash text;
  v_expires timestamptz := coalesce(p_expires_at, now() + interval '7 days');
  v_invite public.workspace_invites;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if not public.can_manage_workspace(p_workspace_id) then
    raise exception 'AKSES_DITOLAK';
  end if;
  if p_role is null or p_role not in ('admin', 'member', 'viewer') then
    raise exception 'PERAN_TIDAK_VALID';
  end if;
  if v_expires <= now() then
    raise exception 'TANGGAL_TIDAK_VALID';
  end if;
  if p_max_uses is not null and p_max_uses <= 0 then
    raise exception 'BATAS_PEMAKAIAN_TIDAK_VALID';
  end if;

  select * into v_ws from public.workspaces where id = p_workspace_id;
  if not found then
    raise exception 'RUANG_TIDAK_DITEMUKAN';
  end if;
  if v_ws.is_archived then
    raise exception 'RUANG_DIARSIPKAN';
  end if;

  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_hash := encode(sha256(convert_to(v_token, 'UTF8')), 'hex');

  insert into public.workspace_invites (
    workspace_id, token_hash, role, expires_at, max_uses, created_by
  )
  values (p_workspace_id, v_hash, p_role, v_expires, p_max_uses, v_uid)
  returning * into v_invite;

  return jsonb_build_object(
    'id', v_invite.id,
    'token', v_token,
    'role', v_invite.role,
    'expires_at', v_invite.expires_at,
    'max_uses', v_invite.max_uses,
    'used_count', v_invite.used_count,
    'created_at', v_invite.created_at
  );
end;
$$;

create or replace function public.revoke_workspace_invite(p_invite_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.workspace_invites;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  select * into v_invite from public.workspace_invites where id = p_invite_id for update;
  if not found then
    raise exception 'UNDANGAN_TIDAK_DITEMUKAN';
  end if;
  if not public.can_manage_workspace(v_invite.workspace_id) then
    raise exception 'AKSES_DITOLAK';
  end if;
  update public.workspace_invites
  set revoked_at = coalesce(revoked_at, now())
  where id = p_invite_id;
  return true;
end;
$$;

create or replace function public.get_workspace_invite_preview(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_hash text;
  v_invite public.workspace_invites;
  v_ws public.workspaces;
  v_member_count integer := 0;
  v_inviter text := 'Pengundang';
  v_already boolean := false;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if p_token is null or char_length(btrim(p_token)) < 16 then
    return jsonb_build_object('ok', false, 'error', 'UNDANGAN_TIDAK_VALID');
  end if;

  v_hash := encode(sha256(convert_to(btrim(p_token), 'UTF8')), 'hex');
  select * into v_invite from public.workspace_invites where token_hash = v_hash;
  if not found
     or v_invite.revoked_at is not null
     or v_invite.expires_at <= now()
     or (v_invite.max_uses is not null and v_invite.used_count >= v_invite.max_uses) then
    return jsonb_build_object('ok', false, 'error', 'UNDANGAN_TIDAK_VALID');
  end if;

  select * into v_ws from public.workspaces where id = v_invite.workspace_id;
  if not found or v_ws.is_archived then
    return jsonb_build_object('ok', false, 'error', 'UNDANGAN_TIDAK_VALID');
  end if;

  select count(*) into v_member_count from public.workspace_members where workspace_id = v_ws.id;
  select coalesce(nullif(btrim(p.full_name), ''), 'Pengundang')
  into v_inviter
  from public.profiles p
  where p.id = v_invite.created_by;
  if v_inviter is null then
    v_inviter := 'Pengundang';
  end if;

  select exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = v_ws.id and wm.user_id = v_uid
  ) into v_already;

  return jsonb_build_object(
    'ok', true,
    'workspace_id', v_ws.id,
    'workspace_name', v_ws.name,
    'kind', v_ws.kind,
    'role', v_invite.role,
    'member_count', v_member_count,
    'inviter_name', v_inviter,
    'expires_at', v_invite.expires_at,
    'already_member', v_already
  );
end;
$$;

create or replace function public.accept_workspace_invite(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_hash text;
  v_invite public.workspace_invites;
  v_ws public.workspaces;
  v_existing_role text;
  v_display text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if p_token is null or char_length(btrim(p_token)) < 16 then
    raise exception 'UNDANGAN_TIDAK_VALID';
  end if;

  v_hash := encode(sha256(convert_to(btrim(p_token), 'UTF8')), 'hex');
  select * into v_invite from public.workspace_invites
  where token_hash = v_hash
  for update;
  if not found
     or v_invite.revoked_at is not null
     or v_invite.expires_at <= now()
     or (v_invite.max_uses is not null and v_invite.used_count >= v_invite.max_uses) then
    raise exception 'UNDANGAN_TIDAK_VALID';
  end if;

  select * into v_ws from public.workspaces where id = v_invite.workspace_id;
  if not found or v_ws.is_archived then
    raise exception 'UNDANGAN_TIDAK_VALID';
  end if;

  select role into v_existing_role from public.workspace_members
  where workspace_id = v_ws.id and user_id = v_uid;
  if v_existing_role is not null then
    return jsonb_build_object(
      'ok', true,
      'workspace_id', v_ws.id,
      'already_member', true,
      'role', v_existing_role
    );
  end if;

  select coalesce(nullif(btrim(p.full_name), ''), split_part(u.email, '@', 1), 'Anggota')
  into v_display
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = v_uid;
  if v_display is null then
    v_display := 'Anggota';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role, display_name)
  values (v_ws.id, v_uid, v_invite.role, v_display);

  update public.workspace_invites
  set used_count = used_count + 1
  where id = v_invite.id;

  return jsonb_build_object(
    'ok', true,
    'workspace_id', v_ws.id,
    'already_member', false,
    'role', v_invite.role
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Anggota
-- ---------------------------------------------------------------------------
create or replace function public.update_workspace_member_role(
  p_workspace_id uuid,
  p_user_id uuid,
  p_role text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if public.workspace_role(p_workspace_id) <> 'owner' then
    raise exception 'AKSES_DITOLAK';
  end if;
  if p_role is null or p_role not in ('admin', 'member', 'viewer') then
    raise exception 'PERAN_TIDAK_VALID';
  end if;
  update public.workspace_members
  set role = p_role
  where workspace_id = p_workspace_id
    and user_id = p_user_id
    and role <> 'owner';
  if not found then
    raise exception 'ANGGOTA_TIDAK_DITEMUKAN';
  end if;
  return true;
end;
$$;

create or replace function public.remove_workspace_member(
  p_workspace_id uuid,
  p_user_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_caller_role text;
  v_target_role text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  v_caller_role := public.workspace_role(p_workspace_id);
  if v_caller_role is null then
    raise exception 'AKSES_DITOLAK';
  end if;

  if p_user_id = v_uid then
    if v_caller_role = 'owner' then
      raise exception 'PEMILIK_TIDAK_BISA_KELUAR';
    end if;
    delete from public.workspace_members
    where workspace_id = p_workspace_id and user_id = v_uid;
    return true;
  end if;

  if v_caller_role not in ('owner', 'admin') then
    raise exception 'AKSES_DITOLAK';
  end if;
  select role into v_target_role from public.workspace_members
  where workspace_id = p_workspace_id and user_id = p_user_id;
  if v_target_role is null then
    raise exception 'ANGGOTA_TIDAK_DITEMUKAN';
  end if;
  if v_target_role = 'owner' then
    raise exception 'TIDAK_BISA_MENGHAPUS_PEMILIK';
  end if;
  if v_caller_role = 'admin' and v_target_role = 'admin' then
    raise exception 'AKSES_DITOLAK';
  end if;

  delete from public.workspace_members
  where workspace_id = p_workspace_id and user_id = p_user_id;
  return true;
end;
$$;

create or replace function public.transfer_workspace_ownership(
  p_workspace_id uuid,
  p_new_owner_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_target_role text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if public.workspace_role(p_workspace_id) <> 'owner' then
    raise exception 'AKSES_DITOLAK';
  end if;
  if p_new_owner_id = v_uid then
    raise exception 'PEMILIK_TIDAK_VALID';
  end if;
  select role into v_target_role from public.workspace_members
  where workspace_id = p_workspace_id and user_id = p_new_owner_id;
  if v_target_role is null then
    raise exception 'ANGGOTA_TIDAK_DITEMUKAN';
  end if;

  update public.workspace_members
  set role = 'admin'
  where workspace_id = p_workspace_id and user_id = v_uid;
  update public.workspace_members
  set role = 'owner'
  where workspace_id = p_workspace_id and user_id = p_new_owner_id;
  update public.workspaces
  set owner_id = p_new_owner_id
  where id = p_workspace_id;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Dompet bersama
-- ---------------------------------------------------------------------------
create or replace function public.save_workspace_wallet(
  p_id uuid,
  p_workspace_id uuid,
  p_name text,
  p_type text,
  p_institution text default null,
  p_initial_balance numeric default 0,
  p_color text default '#10B981',
  p_icon text default 'wallet'
)
returns public.workspace_wallets
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ws public.workspaces;
  v_wallet public.workspace_wallets;
  v_name text := btrim(coalesce(p_name, ''));
  v_institution text := nullif(btrim(coalesce(p_institution, '')), '');
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if not public.can_manage_workspace(p_workspace_id) then
    raise exception 'AKSES_DITOLAK';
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

  select * into v_ws from public.workspaces where id = p_workspace_id;
  if not found then
    raise exception 'RUANG_TIDAK_DITEMUKAN';
  end if;
  if v_ws.is_archived then
    raise exception 'RUANG_DIARSIPKAN';
  end if;

  if exists (
    select 1 from public.workspace_wallets w
    where w.workspace_id = p_workspace_id
      and not w.is_archived
      and lower(btrim(w.name)) = lower(v_name)
      and (p_id is null or w.id <> p_id)
  ) then
    raise exception 'NAMA_DOMPET_SUDAH_DIPAKAI';
  end if;

  if p_id is null then
    insert into public.workspace_wallets (
      workspace_id, name, type, institution, initial_balance, current_balance,
      color, icon, is_default, created_by
    )
    values (
      p_workspace_id, v_name, p_type, v_institution,
      round(p_initial_balance, 2), round(p_initial_balance, 2),
      coalesce(p_color, '#10B981'), coalesce(p_icon, 'wallet'),
      not exists (
        select 1 from public.workspace_wallets w
        where w.workspace_id = p_workspace_id and not w.is_archived
      ),
      v_uid
    )
    returning * into v_wallet;
  else
    update public.workspace_wallets
    set name = v_name,
        type = p_type,
        institution = v_institution,
        initial_balance = round(p_initial_balance, 2),
        color = coalesce(p_color, '#10B981'),
        icon = coalesce(p_icon, 'wallet')
    where id = p_id and workspace_id = p_workspace_id
    returning * into v_wallet;
    if not found then
      raise exception 'DOMPET_TIDAK_DITEMUKAN';
    end if;

    update public.workspace_wallets w
    set current_balance =
          w.initial_balance
          + coalesce((
            select sum(t.amount) from public.workspace_transactions t
            where t.workspace_id = w.workspace_id and t.wallet_id = w.id
              and t.status = 'approved' and t.type = 'income'
          ), 0)
          - coalesce((
            select sum(t.amount) from public.workspace_transactions t
            where t.workspace_id = w.workspace_id and t.wallet_id = w.id
              and t.status = 'approved' and t.type in ('expense', 'transfer')
          ), 0)
          + coalesce((
            select sum(t.amount) from public.workspace_transactions t
            where t.workspace_id = w.workspace_id and t.to_wallet_id = w.id
              and t.status = 'approved' and t.type = 'transfer'
          ), 0)
    where w.id = p_id and w.workspace_id = p_workspace_id
    returning * into v_wallet;
  end if;

  return v_wallet;
end;
$$;

create or replace function public.archive_workspace_wallet(p_id uuid, p_archived boolean)
returns public.workspace_wallets
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_wallet public.workspace_wallets;
  v_active integer;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  select * into v_wallet from public.workspace_wallets where id = p_id for update;
  if not found then
    raise exception 'DOMPET_TIDAK_DITEMUKAN';
  end if;
  if not public.can_manage_workspace(v_wallet.workspace_id) then
    raise exception 'AKSES_DITOLAK';
  end if;

  if coalesce(p_archived, false) then
    if v_wallet.is_archived then
      return v_wallet;
    end if;
    select count(*) into v_active from public.workspace_wallets
    where workspace_id = v_wallet.workspace_id and not is_archived;
    if v_active <= 1 then
      raise exception 'MINIMAL_SATU_DOMPET_AKTIF';
    end if;
    if v_wallet.is_default then
      raise exception 'DOMPET_DEFAULT_TIDAK_BISA_DIARSIPKAN';
    end if;
    update public.workspace_wallets
    set is_archived = true
    where id = p_id
    returning * into v_wallet;
  else
    update public.workspace_wallets
    set is_archived = false,
        is_default = case
          when not exists (
            select 1 from public.workspace_wallets w
            where w.workspace_id = v_wallet.workspace_id
              and w.id <> p_id and w.is_default and not w.is_archived
          ) then true
          else is_default
        end
    where id = p_id
    returning * into v_wallet;
  end if;

  return v_wallet;
end;
$$;

create or replace function public.delete_workspace_wallet(p_id uuid)
returns public.workspace_wallets
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_wallet public.workspace_wallets;
  v_replacement uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  select * into v_wallet from public.workspace_wallets where id = p_id for update;
  if not found then
    raise exception 'DOMPET_TIDAK_DITEMUKAN';
  end if;
  if not public.can_manage_workspace(v_wallet.workspace_id) then
    raise exception 'AKSES_DITOLAK';
  end if;
  if exists (
    select 1 from public.workspace_transactions t
    where t.workspace_id = v_wallet.workspace_id
      and (t.wallet_id = p_id or t.to_wallet_id = p_id)
  ) then
    raise exception 'DOMPET_PUNYA_TRANSAKSI';
  end if;

  delete from public.workspace_wallets where id = p_id;
  if v_wallet.is_default then
    select w.id into v_replacement from public.workspace_wallets w
    where w.workspace_id = v_wallet.workspace_id and not w.is_archived
    order by w.created_at asc
    limit 1;
    if v_replacement is null then
      select w.id into v_replacement from public.workspace_wallets w
      where w.workspace_id = v_wallet.workspace_id
      order by w.created_at asc
      limit 1;
    end if;
    if v_replacement is not null then
      update public.workspace_wallets set is_default = true where id = v_replacement;
    end if;
  end if;

  return v_wallet;
end;
$$;

create or replace function public.set_default_workspace_wallet(p_id uuid)
returns public.workspace_wallets
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_wallet public.workspace_wallets;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  select * into v_wallet from public.workspace_wallets where id = p_id for update;
  if not found then
    raise exception 'DOMPET_TIDAK_DITEMUKAN';
  end if;
  if not public.can_manage_workspace(v_wallet.workspace_id) then
    raise exception 'AKSES_DITOLAK';
  end if;
  if v_wallet.is_archived then
    raise exception 'DOMPET_ARSIP_TIDAK_BISA_DEFAULT';
  end if;

  update public.workspace_wallets
  set is_default = false
  where workspace_id = v_wallet.workspace_id and is_default and id <> p_id;
  update public.workspace_wallets
  set is_default = true
  where id = p_id
  returning * into v_wallet;
  return v_wallet;
end;
$$;

-- ---------------------------------------------------------------------------
-- Kategori bersama
-- ---------------------------------------------------------------------------
create or replace function public.save_workspace_category(
  p_id uuid,
  p_workspace_id uuid,
  p_name text,
  p_type text,
  p_color text default '#94A3B8',
  p_icon text default 'circle-ellipsis',
  p_sort_order integer default null
)
returns public.workspace_categories
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ws public.workspaces;
  v_category public.workspace_categories;
  v_name text := btrim(coalesce(p_name, ''));
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if not public.can_manage_workspace(p_workspace_id) then
    raise exception 'AKSES_DITOLAK';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 40 then
    raise exception 'NAMA_KATEGORI_TIDAK_VALID';
  end if;
  if p_type is null or p_type not in ('income', 'expense') then
    raise exception 'TIPE_KATEGORI_TIDAK_VALID';
  end if;

  select * into v_ws from public.workspaces where id = p_workspace_id;
  if not found then
    raise exception 'RUANG_TIDAK_DITEMUKAN';
  end if;
  if v_ws.is_archived then
    raise exception 'RUANG_DIARSIPKAN';
  end if;

  if exists (
    select 1 from public.workspace_categories c
    where c.workspace_id = p_workspace_id
      and not c.is_archived
      and c.type = p_type
      and lower(btrim(c.name)) = lower(v_name)
      and (p_id is null or c.id <> p_id)
  ) then
    raise exception 'KATEGORI_SUDAH_ADA';
  end if;

  if p_id is null then
    insert into public.workspace_categories (
      workspace_id, name, type, icon, color, is_default, sort_order
    )
    values (
      p_workspace_id, v_name, p_type,
      coalesce(p_icon, 'circle-ellipsis'), coalesce(p_color, '#94A3B8'), false,
      coalesce(p_sort_order, (
        select coalesce(max(c.sort_order), -1) + 1
        from public.workspace_categories c
        where c.workspace_id = p_workspace_id and c.type = p_type
      ))
    )
    returning * into v_category;
  else
    update public.workspace_categories
    set name = v_name,
        color = coalesce(p_color, '#94A3B8'),
        icon = coalesce(p_icon, 'circle-ellipsis')
    where id = p_id and workspace_id = p_workspace_id
    returning * into v_category;
    if not found then
      raise exception 'KATEGORI_TIDAK_DITEMUKAN';
    end if;
  end if;

  return v_category;
end;
$$;

create or replace function public.archive_workspace_category(p_id uuid, p_archived boolean)
returns public.workspace_categories
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_category public.workspace_categories;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  select * into v_category from public.workspace_categories where id = p_id for update;
  if not found then
    raise exception 'KATEGORI_TIDAK_DITEMUKAN';
  end if;
  if not public.can_manage_workspace(v_category.workspace_id) then
    raise exception 'AKSES_DITOLAK';
  end if;
  if not coalesce(p_archived, false) then
    if exists (
      select 1 from public.workspace_categories c
      where c.workspace_id = v_category.workspace_id
        and not c.is_archived
        and c.type = v_category.type
        and lower(btrim(c.name)) = lower(btrim(v_category.name))
        and c.id <> p_id
    ) then
      raise exception 'KATEGORI_SUDAH_ADA';
    end if;
  end if;
  update public.workspace_categories
  set is_archived = coalesce(p_archived, false)
  where id = p_id
  returning * into v_category;
  return v_category;
end;
$$;

create or replace function public.delete_workspace_category(p_id uuid)
returns public.workspace_categories
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_category public.workspace_categories;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  select * into v_category from public.workspace_categories where id = p_id for update;
  if not found then
    raise exception 'KATEGORI_TIDAK_DITEMUKAN';
  end if;
  if not public.can_manage_workspace(v_category.workspace_id) then
    raise exception 'AKSES_DITOLAK';
  end if;
  if exists (
    select 1 from public.workspace_transactions t
    where t.workspace_id = v_category.workspace_id and t.category_id = p_id
  ) then
    raise exception 'KATEGORI_DIPAKAI_TRANSAKSI';
  end if;
  delete from public.workspace_categories where id = p_id;
  return v_category;
end;
$$;

-- ---------------------------------------------------------------------------
-- Transaksi bersama
-- ---------------------------------------------------------------------------
create or replace function public.create_workspace_transaction(
  p_workspace_id uuid,
  p_type text,
  p_amount numeric,
  p_occurred_at timestamptz,
  p_wallet_id uuid,
  p_category_id uuid default null,
  p_to_wallet_id uuid default null,
  p_description text default '',
  p_payment_method text default 'other',
  p_idempotency_key text default null
)
returns public.workspace_transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_role text := public.workspace_role(p_workspace_id);
  v_ws public.workspaces;
  v_tx public.workspace_transactions;
  v_wallet public.workspace_wallets;
  v_to_wallet public.workspace_wallets;
  v_category public.workspace_categories;
  v_amount numeric(16,2) := round(p_amount, 2);
  v_status text;
  v_creator_name text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if v_role is null or v_role not in ('owner', 'admin', 'member') then
    raise exception 'AKSES_DITOLAK';
  end if;

  select * into v_ws from public.workspaces where id = p_workspace_id;
  if not found then
    raise exception 'RUANG_TIDAK_DITEMUKAN';
  end if;
  if v_ws.is_archived then
    raise exception 'RUANG_DIARSIPKAN';
  end if;

  if p_idempotency_key is not null then
    select * into v_tx from public.workspace_transactions
    where workspace_id = p_workspace_id and idempotency_key = p_idempotency_key;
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
  if char_length(coalesce(p_description, '')) > 500 then
    raise exception 'DESKRIPSI_TIDAK_VALID';
  end if;
  if p_payment_method is not null and p_payment_method not in ('cash', 'debit', 'credit', 'bank_transfer', 'ewallet', 'qris', 'other') then
    raise exception 'METODE_TIDAK_VALID';
  end if;

  select * into v_wallet from public.workspace_wallets
  where id = p_wallet_id and workspace_id = p_workspace_id;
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
    select * into v_to_wallet from public.workspace_wallets
    where id = p_to_wallet_id and workspace_id = p_workspace_id;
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
    select * into v_category from public.workspace_categories
    where id = p_category_id and workspace_id = p_workspace_id;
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

  v_status := case
    when v_ws.require_approval and v_role not in ('owner', 'admin') then 'pending'
    else 'approved'
  end;

  select coalesce(nullif(btrim(p.full_name), ''), 'Anggota')
  into v_creator_name
  from public.profiles p
  where p.id = v_uid;
  if v_creator_name is null then
    v_creator_name := 'Anggota';
  end if;

  insert into public.workspace_transactions (
    workspace_id, type, amount, occurred_at, category_id, wallet_id, to_wallet_id,
    description, payment_method, status, created_by, created_by_name, idempotency_key
  )
  values (
    p_workspace_id, p_type, v_amount, p_occurred_at,
    case when p_type = 'transfer' then null else p_category_id end,
    p_wallet_id,
    case when p_type = 'transfer' then p_to_wallet_id else null end,
    coalesce(btrim(p_description), ''),
    coalesce(p_payment_method, 'other'),
    v_status, v_uid, v_creator_name, p_idempotency_key
  )
  returning * into v_tx;

  if v_status = 'approved' then
    perform public.apply_workspace_transaction_effect(
      v_tx.type, v_tx.amount, v_tx.wallet_id, v_tx.to_wallet_id, 1
    );
  end if;

  return v_tx;
exception
  when unique_violation then
    if p_idempotency_key is not null then
      select * into v_tx from public.workspace_transactions
      where workspace_id = p_workspace_id and idempotency_key = p_idempotency_key;
      if found then
        return v_tx;
      end if;
    end if;
    raise;
end;
$$;

create or replace function public.update_workspace_transaction(
  p_id uuid,
  p_type text,
  p_amount numeric,
  p_occurred_at timestamptz,
  p_wallet_id uuid,
  p_category_id uuid default null,
  p_to_wallet_id uuid default null,
  p_description text default '',
  p_payment_method text default 'other'
)
returns public.workspace_transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_old public.workspace_transactions;
  v_tx public.workspace_transactions;
  v_ws public.workspaces;
  v_role text;
  v_wallet public.workspace_wallets;
  v_to_wallet public.workspace_wallets;
  v_category public.workspace_categories;
  v_amount numeric(16,2) := round(p_amount, 2);
  v_status text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  select * into v_old from public.workspace_transactions where id = p_id for update;
  if not found then
    raise exception 'TRANSAKSI_TIDAK_DITEMUKAN';
  end if;

  v_role := public.workspace_role(v_old.workspace_id);
  if v_role is null or v_role not in ('owner', 'admin', 'member') then
    raise exception 'AKSES_DITOLAK';
  end if;
  if v_role not in ('owner', 'admin') and v_old.created_by is distinct from v_uid then
    raise exception 'AKSES_DITOLAK';
  end if;

  select * into v_ws from public.workspaces where id = v_old.workspace_id;
  if not found then
    raise exception 'RUANG_TIDAK_DITEMUKAN';
  end if;
  if v_ws.is_archived then
    raise exception 'RUANG_DIARSIPKAN';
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
  if char_length(coalesce(p_description, '')) > 500 then
    raise exception 'DESKRIPSI_TIDAK_VALID';
  end if;
  if p_payment_method is not null and p_payment_method not in ('cash', 'debit', 'credit', 'bank_transfer', 'ewallet', 'qris', 'other') then
    raise exception 'METODE_TIDAK_VALID';
  end if;

  select * into v_wallet from public.workspace_wallets
  where id = p_wallet_id and workspace_id = v_old.workspace_id;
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
    select * into v_to_wallet from public.workspace_wallets
    where id = p_to_wallet_id and workspace_id = v_old.workspace_id;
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
    select * into v_category from public.workspace_categories
    where id = p_category_id and workspace_id = v_old.workspace_id;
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

  if v_old.status = 'approved' then
    perform public.apply_workspace_transaction_effect(
      v_old.type, v_old.amount, v_old.wallet_id, v_old.to_wallet_id, -1
    );
  end if;

  v_status := case
    when v_ws.require_approval and v_role not in ('owner', 'admin') then 'pending'
    else 'approved'
  end;

  update public.workspace_transactions
  set type = p_type,
      amount = v_amount,
      occurred_at = p_occurred_at,
      category_id = case when p_type = 'transfer' then null else p_category_id end,
      wallet_id = p_wallet_id,
      to_wallet_id = case when p_type = 'transfer' then p_to_wallet_id else null end,
      description = coalesce(btrim(p_description), ''),
      payment_method = coalesce(p_payment_method, 'other'),
      status = v_status
  where id = p_id
  returning * into v_tx;

  if v_status = 'approved' then
    perform public.apply_workspace_transaction_effect(
      v_tx.type, v_tx.amount, v_tx.wallet_id, v_tx.to_wallet_id, 1
    );
  end if;

  return v_tx;
end;
$$;

create or replace function public.delete_workspace_transaction(p_id uuid)
returns public.workspace_transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_old public.workspace_transactions;
  v_role text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  select * into v_old from public.workspace_transactions where id = p_id for update;
  if not found then
    raise exception 'TRANSAKSI_TIDAK_DITEMUKAN';
  end if;
  v_role := public.workspace_role(v_old.workspace_id);
  if v_role is null or v_role not in ('owner', 'admin', 'member') then
    raise exception 'AKSES_DITOLAK';
  end if;
  if v_role not in ('owner', 'admin') and v_old.created_by is distinct from v_uid then
    raise exception 'AKSES_DITOLAK';
  end if;
  if v_old.status = 'approved' then
    perform public.apply_workspace_transaction_effect(
      v_old.type, v_old.amount, v_old.wallet_id, v_old.to_wallet_id, -1
    );
  end if;
  delete from public.workspace_transactions where id = p_id;
  return v_old;
end;
$$;

create or replace function public.approve_workspace_transaction(p_id uuid)
returns public.workspace_transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_tx public.workspace_transactions;
  v_role text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  select * into v_tx from public.workspace_transactions where id = p_id for update;
  if not found then
    raise exception 'TRANSAKSI_TIDAK_DITEMUKAN';
  end if;
  v_role := public.workspace_role(v_tx.workspace_id);
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'AKSES_DITOLAK';
  end if;
  if v_tx.status <> 'pending' then
    raise exception 'TRANSAKSI_TIDAK_MENUNGGU';
  end if;
  update public.workspace_transactions
  set status = 'approved'
  where id = p_id
  returning * into v_tx;
  perform public.apply_workspace_transaction_effect(
    v_tx.type, v_tx.amount, v_tx.wallet_id, v_tx.to_wallet_id, 1
  );
  return v_tx;
end;
$$;

create or replace function public.reject_workspace_transaction(p_id uuid)
returns public.workspace_transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_tx public.workspace_transactions;
  v_role text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  select * into v_tx from public.workspace_transactions where id = p_id for update;
  if not found then
    raise exception 'TRANSAKSI_TIDAK_DITEMUKAN';
  end if;
  v_role := public.workspace_role(v_tx.workspace_id);
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'AKSES_DITOLAK';
  end if;
  if v_tx.status <> 'pending' then
    raise exception 'TRANSAKSI_TIDAK_MENUNGGU';
  end if;
  update public.workspace_transactions
  set status = 'rejected'
  where id = p_id
  returning * into v_tx;
  return v_tx;
end;
$$;

-- ---------------------------------------------------------------------------
-- Hak akses tabel dan fungsi
-- ---------------------------------------------------------------------------
revoke all on public.workspaces, public.workspace_members, public.workspace_invites,
  public.workspace_wallets, public.workspace_categories, public.workspace_transactions from anon;
grant select on public.workspaces, public.workspace_members, public.workspace_wallets,
  public.workspace_categories, public.workspace_transactions to authenticated;
grant select (
  id, workspace_id, role, expires_at, max_uses, used_count, created_by, revoked_at, created_at
) on public.workspace_invites to authenticated;
grant all on public.workspaces, public.workspace_members, public.workspace_invites,
  public.workspace_wallets, public.workspace_categories, public.workspace_transactions to service_role;

revoke execute on function public.workspace_role(uuid) from public, anon;
grant execute on function public.workspace_role(uuid) to authenticated, service_role;

revoke execute on function public.is_workspace_member(uuid) from public, anon;
grant execute on function public.is_workspace_member(uuid) to authenticated, service_role;

revoke execute on function public.can_manage_workspace(uuid) from public, anon;
grant execute on function public.can_manage_workspace(uuid) to authenticated, service_role;

revoke execute on function public.apply_workspace_transaction_effect(text, numeric, uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.apply_workspace_transaction_effect(text, numeric, uuid, uuid, integer) to service_role;

revoke execute on function public.create_workspace(text, text, boolean) from public, anon;
grant execute on function public.create_workspace(text, text, boolean) to authenticated, service_role;

revoke execute on function public.update_workspace(uuid, text, text, boolean) from public, anon;
grant execute on function public.update_workspace(uuid, text, text, boolean) to authenticated, service_role;

revoke execute on function public.archive_workspace(uuid, boolean) from public, anon;
grant execute on function public.archive_workspace(uuid, boolean) to authenticated, service_role;

revoke execute on function public.create_workspace_invite(uuid, text, timestamptz, integer) from public, anon;
grant execute on function public.create_workspace_invite(uuid, text, timestamptz, integer) to authenticated, service_role;

revoke execute on function public.revoke_workspace_invite(uuid) from public, anon;
grant execute on function public.revoke_workspace_invite(uuid) to authenticated, service_role;

revoke execute on function public.get_workspace_invite_preview(text) from public, anon;
grant execute on function public.get_workspace_invite_preview(text) to authenticated, service_role;

revoke execute on function public.accept_workspace_invite(text) from public, anon;
grant execute on function public.accept_workspace_invite(text) to authenticated, service_role;

revoke execute on function public.update_workspace_member_role(uuid, uuid, text) from public, anon;
grant execute on function public.update_workspace_member_role(uuid, uuid, text) to authenticated, service_role;

revoke execute on function public.remove_workspace_member(uuid, uuid) from public, anon;
grant execute on function public.remove_workspace_member(uuid, uuid) to authenticated, service_role;

revoke execute on function public.transfer_workspace_ownership(uuid, uuid) from public, anon;
grant execute on function public.transfer_workspace_ownership(uuid, uuid) to authenticated, service_role;

revoke execute on function public.save_workspace_wallet(uuid, uuid, text, text, text, numeric, text, text) from public, anon;
grant execute on function public.save_workspace_wallet(uuid, uuid, text, text, text, numeric, text, text) to authenticated, service_role;

revoke execute on function public.archive_workspace_wallet(uuid, boolean) from public, anon;
grant execute on function public.archive_workspace_wallet(uuid, boolean) to authenticated, service_role;

revoke execute on function public.delete_workspace_wallet(uuid) from public, anon;
grant execute on function public.delete_workspace_wallet(uuid) to authenticated, service_role;

revoke execute on function public.set_default_workspace_wallet(uuid) from public, anon;
grant execute on function public.set_default_workspace_wallet(uuid) to authenticated, service_role;

revoke execute on function public.save_workspace_category(uuid, uuid, text, text, text, text, integer) from public, anon;
grant execute on function public.save_workspace_category(uuid, uuid, text, text, text, text, integer) to authenticated, service_role;

revoke execute on function public.archive_workspace_category(uuid, boolean) from public, anon;
grant execute on function public.archive_workspace_category(uuid, boolean) to authenticated, service_role;

revoke execute on function public.delete_workspace_category(uuid) from public, anon;
grant execute on function public.delete_workspace_category(uuid) to authenticated, service_role;

revoke execute on function public.create_workspace_transaction(uuid, text, numeric, timestamptz, uuid, uuid, uuid, text, text, text) from public, anon;
grant execute on function public.create_workspace_transaction(uuid, text, numeric, timestamptz, uuid, uuid, uuid, text, text, text) to authenticated, service_role;

revoke execute on function public.update_workspace_transaction(uuid, text, numeric, timestamptz, uuid, uuid, uuid, text, text) from public, anon;
grant execute on function public.update_workspace_transaction(uuid, text, numeric, timestamptz, uuid, uuid, uuid, text, text) to authenticated, service_role;

revoke execute on function public.delete_workspace_transaction(uuid) from public, anon;
grant execute on function public.delete_workspace_transaction(uuid) to authenticated, service_role;

revoke execute on function public.approve_workspace_transaction(uuid) from public, anon;
grant execute on function public.approve_workspace_transaction(uuid) to authenticated, service_role;

revoke execute on function public.reject_workspace_transaction(uuid) from public, anon;
grant execute on function public.reject_workspace_transaction(uuid) to authenticated, service_role;
