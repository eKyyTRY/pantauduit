-- PantauDuit - label jenis ruang bersama yang bisa ditulis pengguna
-- kind tetap enum untuk pengelompokan; kind_label menyimpan teks bebas
-- (misalnya komunitas, tim proyek, arisan) saat pengguna memilih "Lainnya".

alter table public.workspaces add column if not exists kind_label text;

alter table public.workspaces drop constraint if exists workspaces_kind_label_check;
alter table public.workspaces
  add constraint workspaces_kind_label_check
  check (kind_label is null or char_length(btrim(kind_label)) between 1 and 40);

drop function if exists public.create_workspace(text, text, boolean);

create or replace function public.create_workspace(
  p_name text,
  p_kind text default 'other',
  p_require_approval boolean default false,
  p_kind_label text default null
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
  v_kind_label text := nullif(btrim(coalesce(p_kind_label, '')), '');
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
  if p_kind <> 'other' then
    v_kind_label := null;
  end if;
  if v_kind_label is not null and char_length(v_kind_label) > 40 then
    raise exception 'TIPE_RUANG_TIDAK_VALID';
  end if;

  select coalesce(nullif(btrim(p.full_name), ''), 'Pemilik')
  into v_display
  from public.profiles p
  where p.id = v_uid;
  if v_display is null then
    v_display := 'Pemilik';
  end if;

  insert into public.workspaces (name, kind, kind_label, owner_id, require_approval)
  values (v_name, p_kind, v_kind_label, v_uid, coalesce(p_require_approval, false))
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

drop function if exists public.update_workspace(uuid, text, text, boolean);

create or replace function public.update_workspace(
  p_id uuid,
  p_name text,
  p_kind text,
  p_require_approval boolean,
  p_kind_label text default null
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
  v_kind_label text := nullif(btrim(coalesce(p_kind_label, '')), '');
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
  if p_kind <> 'other' then
    v_kind_label := null;
  end if;
  if v_kind_label is not null and char_length(v_kind_label) > 40 then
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
      kind_label = v_kind_label,
      require_approval = coalesce(p_require_approval, require_approval)
  where id = p_id
  returning * into v_ws;

  return v_ws;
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
    'kind_label', v_ws.kind_label,
    'role', v_invite.role,
    'member_count', v_member_count,
    'inviter_name', v_inviter,
    'expires_at', v_invite.expires_at,
    'already_member', v_already
  );
end;
$$;

revoke execute on function public.create_workspace(text, text, boolean, text) from public, anon;
grant execute on function public.create_workspace(text, text, boolean, text) to authenticated, service_role;

revoke execute on function public.update_workspace(uuid, text, text, boolean, text) from public, anon;
grant execute on function public.update_workspace(uuid, text, text, boolean, text) to authenticated, service_role;

revoke execute on function public.get_workspace_invite_preview(text) from public, anon;
grant execute on function public.get_workspace_invite_preview(text) to authenticated, service_role;
