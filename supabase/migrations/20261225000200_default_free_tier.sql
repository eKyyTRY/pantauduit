-- PantauDuit - semua akun terdaftar memakai paket Gratis
-- Akun lama di-backfill ke paket free, dan akun baru otomatis mendapat paket free.

insert into public.subscriptions (
  user_id,
  plan_code,
  billing_cycle,
  status,
  current_period_start,
  current_period_end,
  last_order_id
)
select
  u.id,
  'free',
  null,
  'active',
  null,
  null,
  null
from auth.users u
on conflict (user_id) do update
set
  plan_code = 'free',
  billing_cycle = null,
  status = 'active',
  current_period_start = null,
  current_period_end = null,
  last_order_id = null;

create or replace function public.handle_new_user_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.subscriptions (user_id, plan_code, status)
  values (new.id, 'free', 'active')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_subscription on auth.users;
create trigger on_auth_user_created_subscription
after insert on auth.users
for each row execute function public.handle_new_user_subscription();

revoke execute on function public.handle_new_user_subscription() from public, anon, authenticated;
