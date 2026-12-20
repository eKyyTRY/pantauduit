-- CatatDuit - seed data pasar global (fiktif, untuk pengembangan)
-- Data pengguna demo TIDAK dibuat di sini; pengguna memilih "Gunakan data contoh"
-- di aplikasi sehingga seluruh baris pengguna ditandai is_demo = true.
-- Jalankan setelah migrasi: supabase db reset (menjalankan seed otomatis) atau psql -f supabase/seed.sql.

insert into public.stocks (symbol, name, exchange, sector, currency, last_price, previous_close, last_price_at, price_source, is_active)
values
  ('BBCA', 'Bank Central Asia Tbk.', 'IDX', 'Keuangan', 'IDR', 9750, 9650, now(), 'mock', true),
  ('BBRI', 'Bank Rakyat Indonesia Tbk.', 'IDX', 'Keuangan', 'IDR', 4300, 4340, now(), 'mock', true),
  ('BMRI', 'Bank Mandiri Tbk.', 'IDX', 'Keuangan', 'IDR', 6150, 6100, now(), 'mock', true),
  ('TLKM', 'Telkom Indonesia Tbk.', 'IDX', 'Telekomunikasi', 'IDR', 3150, 3120, now(), 'mock', true),
  ('ASII', 'Astra International Tbk.', 'IDX', 'Industri', 'IDR', 4850, 4800, now(), 'mock', true),
  ('ANTM', 'Aneka Tambang Tbk.', 'IDX', 'Material', 'IDR', 1720, 1690, now(), 'mock', true),
  ('BBNI', 'Bank Negara Indonesia Tbk.', 'IDX', 'Keuangan', 'IDR', 5100, 5050, now(), 'mock', true),
  ('UNVR', 'Unilever Indonesia Tbk.', 'IDX', 'Konsumen', 'IDR', 2100, 2120, now(), 'mock', true),
  ('ICBP', 'Indofood CBP Sukses Makmur Tbk.', 'IDX', 'Konsumen', 'IDR', 11250, 11200, now(), 'mock', true),
  ('INDF', 'Indofood Sukses Makmur Tbk.', 'IDX', 'Konsumen', 'IDR', 6800, 6750, now(), 'mock', true)
on conflict (symbol) do update
set name = excluded.name,
    exchange = excluded.exchange,
    sector = excluded.sector,
    currency = excluded.currency,
    last_price = excluded.last_price,
    previous_close = excluded.previous_close,
    last_price_at = excluded.last_price_at,
    price_source = excluded.price_source,
    is_active = excluded.is_active;

-- Riwayat harga 90 hari terakhir (hari bursa Senin-Jumat), deterministik per simbol & tanggal.
insert into public.stock_price_history (symbol, trade_date, open, high, low, close, volume, source)
select
  s.symbol,
  d::date,
  round(s.last_price * factor, 2) as open,
  round(s.last_price * factor * 1.012, 2) as high,
  round(s.last_price * factor * 0.988, 2) as low,
  round(s.last_price * factor, 2) as close,
  1000000 + (abs(hashtext(s.symbol || d::date::text)) % 9000000) as volume,
  'mock'
from public.stocks s
cross join generate_series(current_date - interval '89 days', current_date - interval '1 day', interval '1 day') as d
cross join lateral (
  select 1 + ((abs(hashtext(s.symbol || d::date::text)) % 241) - 120) / 10000.0 as factor
) f
where extract(isodow from d) between 1 and 5
on conflict (symbol, trade_date) do nothing;
