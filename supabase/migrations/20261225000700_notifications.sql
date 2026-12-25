-- PantauDuit - notifikasi pengumuman dari admin dan status baca pengguna.
-- Penulisan notifikasi hanya lewat service role di panel operasional.

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  severity text not null default 'info' check (severity in ('info', 'success', 'warning')),
  target_type text not null default 'all' check (target_type in ('all', 'plan', 'user')),
  target_value text,
  href text,
  is_active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notifications_target_check check (
    (target_type = 'all' and target_value is null)
    or (target_type = 'plan' and target_value in ('catat', 'pantau', 'bareng'))
    or (target_type = 'user' and target_value is not null)
  ),
  constraint notifications_window_check check (
    ends_at is null or starts_at is null or ends_at > starts_at
  )
);

create index if not exists notifications_active_window_idx
  on public.notifications (is_active, starts_at, ends_at);
create index if not exists notifications_created_at_idx
  on public.notifications (created_at desc);

drop trigger if exists notifications_set_updated_at on public.notifications;
create trigger notifications_set_updated_at
  before update on public.notifications
  for each row execute function public.set_updated_at();

alter table public.notifications enable row level security;

revoke all on table public.notifications from anon, authenticated;
grant select on table public.notifications to authenticated;
grant all on table public.notifications to service_role;

drop policy if exists "notifications_select_target" on public.notifications;
create policy "notifications_select_target" on public.notifications
  for select to authenticated
  using (
    is_active
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at > now())
    and (
      target_type = 'all'
      or (target_type = 'user' and target_value = auth.uid()::text)
      or (
        target_type = 'plan'
        and target_value = (
          select s.plan_code
          from public.subscriptions s
          where s.user_id = auth.uid()
            and s.status = 'active'
            and (s.current_period_end is null or s.current_period_end > now())
          limit 1
        )
      )
    )
  );

create table if not exists public.notification_reads (
  notification_id uuid not null references public.notifications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notification_id, user_id)
);

create index if not exists notification_reads_user_id_idx
  on public.notification_reads (user_id);

alter table public.notification_reads enable row level security;

revoke all on table public.notification_reads from anon, authenticated;
grant select, insert, delete on table public.notification_reads to authenticated;
grant all on table public.notification_reads to service_role;

drop policy if exists "notification_reads_select_own" on public.notification_reads;
create policy "notification_reads_select_own" on public.notification_reads
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "notification_reads_insert_own" on public.notification_reads;
create policy "notification_reads_insert_own" on public.notification_reads
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "notification_reads_delete_own" on public.notification_reads;
create policy "notification_reads_delete_own" on public.notification_reads
  for delete to authenticated
  using (user_id = auth.uid());
