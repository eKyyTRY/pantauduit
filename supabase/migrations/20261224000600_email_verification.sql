-- PantauDuit - penanda verifikasi email setelah onboarding
-- Kolom baru otomatis terisi untuk akun lama, lalu default dihapus agar akun baru wajib verifikasi.
alter table public.profiles
  add column if not exists email_verified_at timestamptz default now();

alter table public.profiles
  alter column email_verified_at drop default;
