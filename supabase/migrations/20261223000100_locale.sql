-- 011: preferensi bahasa pengguna
alter table public.profiles drop constraint if exists profiles_locale_check;
alter table public.profiles
  add constraint profiles_locale_check
  check (locale in ('id', 'ms', 'en', 'ja', 'zh', 'de', 'ar'));
