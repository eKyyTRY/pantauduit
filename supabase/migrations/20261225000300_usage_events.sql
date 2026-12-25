-- PantauDuit - pencatatan pemakaian fitur berkuota bulanan (AI chat, scan struk)
-- Pengguna hanya dapat membaca dan menambah event miliknya sendiri.
-- Penghitung kuota dilakukan di server; service role tetap dapat menulis.

create table if not exists public.usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('ai_chat', 'receipt_scan')),
  created_at timestamptz not null default now()
);

create index if not exists usage_events_user_kind_created_idx
  on public.usage_events (user_id, kind, created_at desc);

alter table public.usage_events enable row level security;

drop policy if exists "usage_events_select_own" on public.usage_events;
create policy "usage_events_select_own" on public.usage_events
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "usage_events_insert_own" on public.usage_events;
create policy "usage_events_insert_own" on public.usage_events
  for insert to authenticated with check (auth.uid() = user_id);
