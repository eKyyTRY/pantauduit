# PantauDuit

Platform manajemen keuangan dan investasi pribadi untuk pengguna Indonesia: catat pemasukan, pengeluaran, dan transfer; pantau dompet, aset non-kas, target tabungan, dan portofolio saham IDX; lihat statistik, laporan PDF/Excel/CSV, dan tanya AI Financial Assistant.

**Repo:** [github.com/eKyyTRY/percatatan-keuangan](https://github.com/eKyyTRY/percatatan-keuangan)

Sumber requirement: `PRD-PantauDuit.md` · Arah desain: `DESIGN.md` · Panduan agen: `AGENTS.md`.

## Status jujur saat ini

Aplikasi **berjalan penuh di Supabase**:

- **Penyimpanan data**: seluruh data keuangan (dompet, transaksi, aset, target, portofolio, watchlist, dividen, snapshot, percakapan AI, profil, lampiran, avatar) dibaca dan ditulis ke Supabase melalui server action (`src/app/actions/finance.ts`) dengan RLS, RPC atomik, dan Storage. Tidak ada lagi penyimpanan data keuangan di `localStorage` browser.
- **Autentikasi** terhubung ke **Supabase Auth** (email/password, reset kata sandi, sesi cookie SSR, proteksi route lewat `src/proxy.ts`). `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` wajib diisi.
- **Data pasar** memakai **Yahoo Finance** untuk harga saham IDX secara realtime (polling 30 detik) dan **gold-api.com** + Yahoo Finance untuk harga emas, tanpa API key berbayar. Harga emas dikonversi dari USD/oz ke IDR/gram memakai kurs USD/IDR dari open.er-api.com. Set `MARKET_DATA_PROVIDER=mock` untuk memakai provider simulasi deterministik. Adapter penyedia berbayar aktif bila `MARKET_DATA_PROVIDER=provider` + API key diisi.
- **AI Assistant** memakai mesin ringkasan otomatis deterministik (`Mode ringkasan otomatis`) dan tidak memanggil LLM kecuali kunci LLM diisi.
- **Skema Supabase** (tabel, constraint, index, RLS, Storage, RPC atomik, view `portfolio_holdings`) tersedia di `supabase/migrations/`. Semua file migrasi perlu dijalankan berurutan di proyek Supabase. Lihat bagian [Database Supabase](#database-supabase).

## Menjalankan

Prasyarat: Node.js 20+ (diuji di Node 24) dan npm.

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`, lalu daftar akun baru atau masuk. Akun demo dan fitur muat data contoh sudah dihapus; mulai dari profil dan dompet sendiri di onboarding.

Tanpa kredensial Supabase, aplikasi tidak dapat dipakai; isi `.env.local` terlebih dahulu.

### Skrip

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Server pengembangan Next.js |
| `npm run build` | Build produksi |
| `npm run start` | Menjalankan hasil build |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Typecheck TypeScript strict |
| `npm test` | Unit test (`node --import tsx --test tests/*.test.ts`) |

## Demo 3 menit

1. **Daftar dan selesaikan onboarding** (profil → dompet → transaksi pertama) → Dashboard menampilkan ringkasan dompet, arus kas, dan target sesuai data yang dicatat.
2. **Transaksi** → Tambah Transaksi (mis. pengeluaran `25rb`) atau transfer antar dompet. Transfer tidak mengubah pemasukan/pengeluaran.
3. **Statistik** → Ganti periode (bulan ini, 3 bulan, kustom). Bandingkan dengan periode setara; lihat heatmap aktivitas, lonjakan kategori, dan peringatan.
4. **Target Tabungan** → Buka "Laptop Baru" → Tambah Kontribusi. Progres berubah, saldo dompet tidak berubah (earmark).
5. **Investasi** → Tambah transaksi beli/jual BBCA (kalkulator P/L menampilkan avg cost setelah fee), tambah watchlist, catat dividen, refresh harga (cooldown 60 detik). Harga saham dan emas diperbarui otomatis tiap 30 detik dari Yahoo Finance. Tab Emas menampilkan harga per gram, riwayat, dan aset emas dengan valuasi otomatis.
6. **AI Assistant** → Klik salah satu dari 7 pertanyaan baku. Jawaban menyebut periode, sumber data, dan angka yang sama dengan mesin keuangan.
7. **Laporan** → Pilih periode → pratinjau → Unduh PDF / Excel (.xlsx) / CSV. Jika mode privasi aktif, muncul konfirmasi sebelum mengunduh.
8. **Mode privasi** → Klik ikon mata di topbar; semua nominal termasuk sumbu/tooltip grafik menjadi `Rp••••••` dan tetap tersembunyi setelah reload.
9. **Settings** → Ubah profil, kategori, preferensi, keamanan (hapus akun), dan lihat status integrasi di tab Integrasi.

## Fitur P0

- **Landing, autentikasi Supabase Auth, onboarding 3 langkah** (profil → dompet → transaksi pertama).
- **Dashboard**: KPI kekayaan bersih, pemasukan, pengeluaran, arus kas, grafik kekayaan 90 hari, arus kas 6 bulan, komposisi kategori, target, portofolio, transaksi terbaru, peringatan.
- **Transaksi**: pemasukan, pengeluaran, transfer; filter jenis/dompet/kategori/bulan/pencarian; pagination; edit/hapus; lampiran struk (dikompresi di browser); idempotency key.
- **Statistik**: 7 preset periode + rentang kustom (maks 5 tahun), pembanding periode setara, tren (harian/mingguan/bulanan), breakdown kategori, heatmap aktivitas, peringatan overspending/lonjakan kategori/penurunan saving rate, ringkasan bulanan & tahunan.
- **Dompet**: daftar, detail dengan riwayat saldo (1M/3M/6M/ALL), transfer, edit, arsip, hapus (dompet yang punya transaksi hanya bisa diarsipkan); dompet default tidak bisa diarsipkan.
- **Aset**: aset non-kas per kategori, valuasi manual (append-only), profil likuiditas, ringkasan perolehan vs nilai kini.
- **Investasi**: portofolio (lots, avg cost moving average termasuk fee beli, unrealized/realized P/L, dividen, total return, alokasi, performa), watchlist, riwayat transaksi, dividen, detail saham dengan grafik harga; jual melebihi lots ditolak; fallback harga `last_price → previous_close → biaya perolehan`. Harga saham IDX realtime dari Yahoo Finance (polling 30 detik, cache 30 detik, circuit breaker, single-flight). Tab Emas: harga per gram dari gold-api.com + Yahoo Finance, dikonversi dari USD/oz ke IDR/gram, riwayat harga, aset emas dengan valuasi otomatis (nilai = harga/gram x jumlah gram, diperbarui setiap sinkronisasi).
- **Target Tabungan**: target, kontribusi (earmark), progres, proyeksi, pengingat deadline/kontribusi, arsip.
- **AI Assistant**: 10 tool deterministik, guardrail (topik luar, prompt injection, saran investasi, PII), kuota 30 pesan/hari WIB, streaming NDJSON, riwayat percakapan, fallback lokal 7 pertanyaan baku.
- **Laporan**: pratinjau dan export PDF, Excel (8 sheet), CSV (BOM UTF-8); batas 10.000 baris; nama file konsisten; angka memakai mesin yang sama dengan UI.
- **Settings**: profil & avatar, kategori (termasuk arsip), preferensi privasi, hapus akun (konfirmasi ketik `HAPUS`), status integrasi.

## Struktur proyek

```text
src/
  app/
    (app)/                 # 10 rute utama ber-auth: dashboard, transactions, statistics,
                           # wallets, assets, investments, saving-goals, assistant, reports, settings
    api/                   # ai/chat (streaming), export/pdf|xlsx|csv, market/quotes, market/history,
                           # market/gold/history, market/refresh, account/delete, cron/market-sync,
                           # cron/snapshots, status
    login, register, forgot-password, reset-password, onboarding, auth/callback, page (landing)
  proxy.ts                 # refresh cookie Supabase + proteksi route (Next.js 16 Proxy)
  components/
    app/                   # app-shell, dialog transaksi/dompet/portofolio/target, assistant workspace
    charts.tsx, controls.tsx, money.tsx, kpi-card.tsx, states.tsx, ui/ (shadcn base-nova)
  lib/
    finance.ts             # saldo dompet, kekayaan bersih, ringkasan, kategori, target, peringatan
    portfolio.ts           # lots, avg cost, P/L, simulasi, staleness harga
    analytics.ts           # rentang & pembanding periode, tren, heatmap, peringatan
    ai/                    # tools, guardrails, fallback lokal, provider LLM opsional
    export/                # data laporan, PDF, XLSX, CSV, nama file, validasi request
    market-data/           # adapter provider, mock deterministik, cache/circuit breaker
    seed.ts                # data contoh fiktif (Raka) sesuai PRD §16.1
    store.tsx              # state lokal localStorage + orkestrasi aksi lokal/cloud + jembatan Supabase Auth
    store-merge.ts         # penggabungan store cloud dengan kutipan pasar terbaru di klien
    supabase/              # client browser/server/admin + helper auth (pemetaan error, sesi)
supabase/
  migrations/              # skema, RLS + Storage, RPC atomik
  seed.sql                 # master saham + riwayat harga simulasi 90 hari
tests/                     # unit test mesin keuangan, portofolio, analytics, AI, export, market
```

## Environment

Salin `.env.example` ke `.env.local`. Jangan pernah commit `.env.local` atau nilai rahasia.

| Variabel | Fungsi |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | URL dan anon key Supabase (client/server). Mengaktifkan Supabase Auth, `src/proxy.ts`, dan callback `/auth/callback` |
| `SUPABASE_SERVICE_ROLE_KEY` | Hanya server: cron, market sync, operasi admin (termasuk hapus akun via `/api/account/delete`). Jangan pakai prefix `NEXT_PUBLIC_` |
| `MARKET_DATA_PROVIDER`, `MARKET_DATA_API_KEY`, `MARKET_DATA_BASE_URL` | Provider saham. `yahoo` (default) memakai Yahoo Finance tanpa API key; `mock` untuk simulasi; `provider` + key + URL untuk adapter berbayar |
| `MARKET_DATA_CACHE_TTL_SECONDS` | TTL cache harga saham di server (detik, default 30) |
| `YAHOO_FINANCE_BASE_URL` | Base URL Yahoo Finance (opsional, default `https://query1.finance.yahoo.com`) |
| `GOLD_API_URL` | URL API harga emas spot (opsional, default `https://api.gold-api.com/price/XAU`) |
| `FX_API_URL` | URL API kurs USD/IDR (opsional, default `https://open.er-api.com/v6/latest/USD`) |
| `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` | LLM opsional untuk AI Assistant. Tanpa ini, mode ringkasan otomatis dipakai |
| `CRON_SECRET` | Bearer token untuk `/api/cron/market-sync` dan `/api/cron/snapshots` |

## Autentikasi Supabase

Saat `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` diisi, UI auth memakai Supabase Auth:

- **Register**: `signUp` dengan metadata `full_name`; email konfirmasi diarahkan ke `/auth/callback?next=/onboarding`. Bila konfirmasi email aktif, UI menampilkan instruksi cek kotak masuk, bukan langsung masuk. Pesan error tidak membocorkan apakah email terdaftar.
- **Login**: `signInWithPassword`; pengguna yang sudah login diarahkan dari `/login` dan `/register` ke `/dashboard`. Parameter `?next=` yang aman dihormati setelah login.
- **Lupa kata sandi**: `resetPasswordForEmail` dengan redirect `/auth/callback?next=/reset-password`; pesan sukses selalu generik.
- **Reset kata sandi**: `/auth/callback` menukar `code` (atau `token_hash` + `type`) menjadi sesi, lalu `/reset-password` memanggil `updateUser({ password })`, mengakhiri sesi, dan mengarahkan ke `/login`.
- **Ubah kata sandi (Settings → Keamanan)**: memverifikasi kata sandi saat ini lewat `signInWithPassword`, lalu `updateUser({ password })`. Kata sandi minimal 8 karakter dengan huruf dan angka.
- **Logout**: `signOut()` lalu redirect ke `/`.
- **Hapus akun**: `POST /api/account/delete` memverifikasi sesi di server, menghapus file Storage milik pengguna, lalu `auth.admin.deleteUser` (data tabel terhapus via cascade). Memerlukan `SUPABASE_SERVICE_ROLE_KEY` di server.
- **Proteksi route**: `src/proxy.ts` (konvensi Proxy Next.js 16) me-refresh cookie sesi, melindungi `(app)` dan `/onboarding`, mengarahkan pengguna anonim ke `/login?next=...`, dan mengarahkan pengguna login dari `/login`/`/register` ke `/dashboard`. Route publik: `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/callback`.
- **Callback URL**: daftarkan `http://localhost:3000/auth/callback` (dan URL produksi) di Supabase Authentication → URL Configuration → Redirect URLs. Jalankan migrasi agar trigger `handle_new_user` membuat profil + 16 kategori bawaan.

Tanpa env Supabase, `StoreProvider` memakai sesi lokal (`catatduit.session.v1`) dan halaman auth menampilkan catatan mode lokal. Dengan env Supabase, data keuangan disimpan di database Supabase (bukan `localStorage`); data lokal per email yang tersisa di browser ditawarkan untuk diimpor satu kali lewat dialog setelah login.

## Bot Telegram

Integrasi bot Telegram memakai webhook `/api/telegram/webhook` dan hanya aktif untuk akun cloud (Supabase). Isi `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`, dan `CRON_SECRET` di `.env.local` / Vercel. Setelah deploy HTTPS, daftarkan webhook dan menu perintah:

```bash
npm run telegram:setup -- https://domain-pantauduit.vercel.app
```

Tautkan akun dari Settings → Pengingat → **Buat kode penautan**, lalu buka tautan Telegram atau kirim `/start KODE` ke bot. Perintah yang tersedia: `/ringkasan`, `/saldo`, `/anggaran`, `/pengingat`, `/bantuan`. Untuk pengingat otomatis, jadwalkan cron harian ke `/api/cron/notifications` dengan header `Authorization: Bearer <CRON_SECRET>`.

## Database Supabase

Migrasi ada di `supabase/migrations/` dan dirancang aman dijalankan berurutan:

1. `20261220000100_schema.sql` — 18 tabel + view `portfolio_holdings` (`security_invoker = true`), constraint (`amount > 0`, transfer wajib `to_wallet_id` berbeda, kategori sesuai tipe, lots > 0, unik per pengguna, dll.), index minimum, trigger `updated_at`, trigger `handle_new_user` yang membuat profil + 16 kategori bawaan, dan sinkronisasi valuasi aset terbaru.
2. `20261220000200_rls.sql` — RLS aktif di semua tabel; policy kepemilikan `auth.uid()`; `stocks` dan `stock_price_history` read-only untuk `authenticated`; bucket privat `receipts` (5 MB) dan `avatars` (2 MB) beserta policy folder `auth.uid()`; grant tabel.
3. `20261220000300_rpc.sql` — RPC atomik:
   - `create_transaction`, `create_transfer`, `update_transaction`, `delete_transaction` (saldo dompet berubah dalam transaksi DB yang sama, idempotency key ditangani)
   - `reconcile_wallet_balances`
   - `record_portfolio_transaction`, `update_portfolio_transaction`, `delete_portfolio_transaction` (validasi kronologis lots, tolak lots negatif)
   - `add_goal_contribution`, `update_goal_contribution`, `delete_goal_contribution` (status target tersinkron)
   - `claim_market_refresh` (cooldown 60 detik per pengguna)
   - `create_daily_snapshots` (hanya `service_role`; upsert snapshot kekayaan & portofolio harian)
   - `clear_demo_data`
4. `20261220000400_sync.sql` — kolom tambahan (`assets.auto_valuation`, `transactions.receipt_name`, `ai_messages.meta`), policy update `asset_valuations`, RPC sinkronisasi data (`save_wallet`, `archive_wallet`, `delete_wallet`, `set_default_wallet`, `save_category`, `archive_category`, `delete_category`, `save_goal`, `set_goal_archived`, `record_asset_valuation`, `sync_gold_asset_valuations`, `refresh_user_snapshots`), dan fungsi `is_demo_mode()`.

Dengan Supabase CLI:

```bash
supabase start
supabase db reset          # menjalankan migrasi + supabase/seed.sql
```

Atau manual di SQL Editor/psql: jalankan keempat file migrasi berurutan, lalu `supabase/seed.sql` (10 saham master IDX + riwayat harga simulasi 90 hari).

Catatan: migrasi belum dieksekusi terhadap Postgres/Supabase sungguhan di lingkungan pengembangan ini karena tidak tersedia instance lokal; uji integrasi RPC dan uji RLS dua pengguna masih perlu dijalankan setelah instance tersedia.

## Pengujian

`npm test` menjalankan 64 unit test:

- `tests/format.test.ts` — parser nominal (`25000`, `25.000`, `25rb`, `25k`, `1,5jt`, `1.5jt`, tolak 0/negatif/huruf/>2 desimal/>15 digit), formatter rupiah/persen/tanggal, akhir bulan & kabisat.
- `tests/finance.test.ts` — saldo dompet, transfer tidak dihitung pemasukan/pengeluaran, saving rate 37,5% dan N/A saat pemasukan 0, kekayaan bersih, angka data contoh Rp74.275.000, pembanding bulanan irisan setara, progres & pengingat target.
- `tests/portfolio.test.ts` — avg cost 9.015 dengan fee beli, realized P/L 232.500, jual sebagian/semua, tolak jual melebihi lots, urutan kronologis, fallback harga, simulasi, staleness harga.
- `tests/analytics.test.ts` — rentang periode setara, validasi kustom, granularitas tren, aktivitas harian, peringatan overspending/lonjakan/penurunan saving rate.
- `tests/ai.test.ts` — 7 pertanyaan baku dengan data contoh, data kosong ("Data belum cukup"), saving rate N/A, guardrail, sanitasi PII.
- `tests/export.test.ts` — resolusi periode, nama file, konsistensi laporan dengan engine, CSV escaping + BOM, batas 10.000 baris, validasi request.
- `tests/market.test.ts` — mock deterministik, riwayat berurutan, deduplikasi & batas batch refresh, provider default Yahoo, `toYahooSymbol` suffix `.JK`, `parseYahooQuote` dan `parseYahooHistory` dari fixture, konversi emas `goldPerGramFromUsd`, `combineGoldHistory` forward-fill FX, gold quote dan riwayat mock.
- `tests/local-auth.test.ts` — hash kata sandi lokal ber-salt, normalisasi email, pemisahan key store per akun, validasi registry akun.
- `tests/supabase-sync.test.ts` — mapper baris Supabase, pemetaan error RPC ke pesan Indonesia, sanitasi payload impor lokal, pemetaan ulang ID/kategori/lampiran pada `buildImportPayload`, dan penggabungan kutipan pasar terbaru pada `mergeRemoteStore`.

Verifikasi browser (Chrome headless, Playwright) yang sudah dijalankan:

- Semua 13 rute (termasuk halaman detail) pada 360, 768, dan 1440 px: tidak ada horizontal overflow halaman, tidak ada teks < 12 px, tidak ada error console.
- Daftar dan onboarding → dashboard; mode privasi menyamarkan dan bertahan setelah reload; konfirmasi export saat mode privasi aktif.
- Tambah transaksi muncul di daftar; pembelian saham BBCA memperbarui biaya perolehan menjadi Rp23.410.000; simulator avg cost menampilkan nilai setelah fee.
- AI Assistant menjawab pertanyaan baku dengan angka dan sumber.
- Export CSV, PDF, dan XLSX terunduh dengan nama file sesuai pola.

Belum terotomasi: integration test RPC/rollback/idempotency, test RLS dua pengguna + Storage, dan suite E2E Playwright yang tersimpan di repo. Kuota AI 30/hari dan cooldown refresh 60 detik diuji lewat logika aplikasi, bukan beban paralel.

## Batasan yang perlu diketahui

- Sinkronisasi Supabase sudah diimplementasikan (server action, RLS, RPC, Storage, impor data lokal) tetapi belum diuji end-to-end terhadap instance Supabase sungguhan: `.env.local` di lingkungan ini masih kosong dan keempat migrasi belum diterapkan ke proyek Supabase. Verifikasi cloud (login, mutasi, RLS dua pengguna, unggah lampiran, impor lokal) perlu dijalankan setelah kredensial dan migrasi tersedia. Rute API AI/export/refresh masih menerima data dari client dan memvalidasinya, bukan mengambil ulang dari database.
- Rate limit export 10 permintaan/jam belum ditegakkan di server; cooldown refresh manual 60 detik berjalan di memori server per pengguna.
- `npm audit` masih melaporkan 8 kerentanan (6 moderate, 2 high) dari dependensi transitif (antara lain `uuid` via `exceljs`); belum diperbaiki karena perbaikan yang tersedia berupa breaking change.
- Teks dan angka demo sepenuhnya fiktif dan berlabel; jangan gunakan data keuangan nyata untuk demo, test, atau screenshot.

## Deploy ke Vercel

1. Push repo ke GitHub (sudah di [github.com/eKyyTRY/percatatan-keuangan](https://github.com/eKyyTRY/percatatan-keuangan)).
2. Buka [vercel.com/new](https://vercel.com/new) → import repo `percatatan-keuangan`.
3. Framework preset: **Next.js** (terdeteksi otomatis).
4. Tambahkan environment variables di Vercel Project Settings → Environment Variables (lihat tabel di bagian [Environment](#environment)). Minimal untuk mode lokal: tidak perlu env sama sekali. Untuk Supabase Auth: `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Untuk cron dan admin: `SUPABASE_SERVICE_ROLE_KEY` + `CRON_SECRET`.
5. Deploy. Vercel akan menjalankan `npm run build` secara otomatis.

Untuk Supabase: jalankan migrasi di `supabase/migrations/` ke instance Supabase Anda (lihat [Database Supabase](#database-supabase)), dan daftarkan URL produksi Vercel di Supabase Authentication → URL Configuration → Redirect URLs.

## Lisensi

MIT — bebas dipakai, dimodifikasi, dan didistribusikan.
