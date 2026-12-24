-- PantauDuit - penanda verifikasi email setelah onboarding
alter table public.profiles
  add column if not exists email_verified_at timestamptz;

-- Akun lama yang sudah dipakai dianggap terverifikasi agar tidak diminta verifikasi ulang.
update public.profiles
set email_verified_at = coalesce(email_verified_at, created_at)
where email_verified_at is null
  and onboarding_completed_at is not null;
