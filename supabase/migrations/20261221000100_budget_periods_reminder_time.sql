-- PantauDuit - periode anggaran (harian/mingguan/bulanan) dan jam pengingat

alter table public.budgets
  add column if not exists period text not null default 'monthly';

alter table public.budgets drop constraint if exists budgets_period_check;
alter table public.budgets
  add constraint budgets_period_check check (period in ('daily', 'weekly', 'monthly'));

drop index if exists public.budgets_user_total_unique_idx;
drop index if exists public.budgets_user_category_unique_idx;

create unique index if not exists budgets_user_total_period_unique_idx
  on public.budgets (user_id, period) where category_id is null;
create unique index if not exists budgets_user_category_period_unique_idx
  on public.budgets (user_id, category_id, period) where category_id is not null;

alter table public.reminders drop constraint if exists reminders_repeat_check;
alter table public.reminders
  add constraint reminders_repeat_check check (repeat in ('none', 'monthly', 'weekly', 'daily'));

alter table public.reminders add column if not exists remind_time text;
alter table public.reminders drop constraint if exists reminders_remind_time_check;
alter table public.reminders
  add constraint reminders_remind_time_check
  check (remind_time is null or remind_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
