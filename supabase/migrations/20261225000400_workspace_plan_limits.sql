-- PantauDuit - Batas paket untuk Ruang Bersama
-- Ruang Bersama hanya untuk paket Bareng, maksimal 5 anggota per ruang.

create or replace function public.enforce_workspace_plan_limits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_plan text;
  v_count integer;
begin
  select owner_id into v_owner from public.workspaces where id = new.workspace_id;
  if v_owner is null then
    raise exception 'RUANG_TIDAK_DITEMUKAN' using errcode = 'P0002';
  end if;

  select coalesce(
    (select plan_code from public.subscriptions where user_id = v_owner),
    'free'
  ) into v_plan;

  if v_plan <> 'bareng' then
    raise exception 'PAKET_BARENG_DIPERLUKAN' using errcode = 'P0001';
  end if;

  select count(*) into v_count from public.workspace_members where workspace_id = new.workspace_id;
  if v_count >= 5 then
    raise exception 'ANGGOTA_PENUH' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists workspace_members_plan_limit on public.workspace_members;
create trigger workspace_members_plan_limit
before insert on public.workspace_members
for each row execute function public.enforce_workspace_plan_limits();
