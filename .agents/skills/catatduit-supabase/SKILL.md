---
name: catatduit-supabase
description: Skema PostgreSQL, RLS, Storage, Auth, RPC atomik, idempotency, dan keamanan CatatDuit di Supabase. Gunakan saat membuat atau mengubah tabel, migrasi, policy RLS, bucket, server action, auth, atau operasi saldo/portofolio.
---

# CatatDuit - Supabase, RLS & Keamanan

Sumber requirement: `PRD-CatatDuit.md` §7, §9, FR-02, FR-04, FR-06, FR-11, FR-15.

## Entitas & konvensi

Tabel utama (field lengkap di PRD §7.1):

- Pengguna: `profiles`
- Keuangan: `wallets`, `categories`, `transactions`
- Aset: `assets`, `asset_valuations`
- Target: `saving_goals`, `goal_contributions`
- Pasar: `stocks`, `stock_price_history`
- Portofolio: `portfolio_transactions`, `portfolio_holdings` (view/cache), `watchlist`, `dividends`
- Snapshot: `net_worth_snapshots`, `portfolio_snapshots`
- AI: `ai_conversations`, `ai_messages`

Konvensi wajib:

- Semua tabel milik pengguna: `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, `created_at`, `updated_at` (kecuali append-only).
- `profiles.id` = `auth.users.id`.
- ID `UUID`; waktu `TIMESTAMPTZ`; tanggal laporan dikelompokkan di `Asia/Jakarta`.
- Uang `NUMERIC(16,2)`; harga per lembar `NUMERIC(16,2)`; lots `INTEGER`; kuantitas aset `NUMERIC(18,6)`.
- Semua tabel milik pengguna memiliki `is_demo BOOLEAN NOT NULL DEFAULT FALSE` untuk pembersihan data contoh.
- Nama tabel/kolom/enum dalam bahasa Inggris; UI dalam Bahasa Indonesia.
- Migrasi ada di `supabase/migrations/` dan harus aman dijalankan berurutan. Jangan mengedit database produksi manual.
- Trigger `handle_new_user` membuat `profiles` dan 16 kategori bawaan (7 pemasukan, 9 pengeluaran) untuk pengguna baru.

## Autentikasi dan sesi

- Supabase Auth untuk email/password dan Google OAuth.
- Gunakan `@supabase/ssr`: `createServerClient` di server, `createBrowserClient` hanya untuk auth/UI yang membutuhkan.
- Middleware me-refresh cookie sesi dan melindungi route `(app)` serta `/onboarding`.
- Callback OAuth/email di `/auth/callback` menukar code dengan sesi lalu redirect.
- Route publik: `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/callback`.
- Pengguna yang sudah login diarahkan dari `/login` dan `/register` ke `/dashboard`.
- Password ditangani Supabase Auth; aplikasi tidak menyimpan atau mencatat password.
- Pesan error auth tidak boleh membocorkan apakah email terdaftar.
- Logout menghapus sesi dan mengarahkan ke `/`.

## Pola RLS

Aktifkan RLS di semua tabel. Default deny. Pola dasar tabel milik pengguna:

```sql
alter table public.transactions enable row level security;

create policy "transactions_select_own"
on public.transactions for select
to authenticated
using (auth.uid() = user_id);

create policy "transactions_insert_own"
on public.transactions for insert
to authenticated
with check (auth.uid() = user_id);

create policy "transactions_update_own"
on public.transactions for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "transactions_delete_own"
on public.transactions for delete
to authenticated
using (auth.uid() = user_id);
```

Profiles:

```sql
alter table public.profiles enable row level security;

create policy "profiles_select_own"
on public.profiles for select
to authenticated
using (id = auth.uid());

create policy "profiles_update_own"
on public.profiles for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());
```

Tabel global `stocks` dan `stock_price_history`:

```sql
alter table public.stocks enable row level security;

create policy "stocks_read_authenticated"
on public.stocks for select
to authenticated
using (true);

-- Tidak ada policy insert/update/delete untuk anon/authenticated.
-- Tulis hanya lewat service role di server/cron.
```

Aturan policy:

- Jangan memberi policy `insert/update/delete` ke `stocks` atau `stock_price_history` untuk client.
- View (`portfolio_holdings`, ringkasan lain) wajib `security_invoker = true` agar RLS tabel dasar berlaku.
- Jangan memakai `user_id` dari body request untuk menentukan kepemilikan; selalu `auth.uid()`.
- Storage juga dilindungi policy, bukan hanya tabel.
- Uji RLS dengan dua pengguna berbeda: A tidak boleh `SELECT`, `INSERT`, `UPDATE`, `DELETE` baris B, dan tidak boleh membaca file B.

## Storage

Bucket privat:

- `receipts` untuk bukti transaksi (JPG, PNG, WebP, PDF; maks 5 MB; 1 file per transaksi).
- `avatars` untuk foto profil (maks 2 MB).

Path:

```text
receipts/{user_id}/{transaction_id}/{uuid}.{ext}
avatars/{user_id}/{uuid}.{ext}
```

Policy storage (pola):

```sql
create policy "receipts_read_own"
on storage.objects for select
to authenticated
using (
  bucket_id = 'receipts'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "receipts_insert_own"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'receipts'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "receipts_delete_own"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'receipts'
  and (storage.foldername(name))[1] = auth.uid()::text
);
```

- Tampilkan lampiran via signed URL berumur pendek (<= 5 menit), bukan URL publik.
- Hapus transaksi juga menghapus file lampiran terkait.
- Jangan menyimpan nomor rekening lengkap. Hanya `account_number_last4` yang boleh disimpan.

## Operasi atomik (RPC/transaksi DB)

Operasi berikut tidak boleh dipecah menjadi beberapa request client:

| Operasi | Efek atomik |
| --- | --- |
| `create_transaction` | Validasi -> insert transaksi -> update saldo dompet -> commit |
| `update_transaction` | Reverse efek lama -> validasi -> apply efek baru -> update saldo -> commit |
| `delete_transaction` | Reverse saldo -> hapus transaksi -> hapus lampiran |
| `create_transfer` | Insert transfer -> kurangi saldo asal -> tambah saldo tujuan |
| `record_portfolio_transaction` | Validasi kronologis lots -> insert -> recalc holding |
| `update/delete_portfolio_transaction` | Recalc seluruh riwayat -> tolak jika lots negatif -> simpan |
| `add/update/delete_goal_contribution` | Validasi -> ubah kontribusi -> recalc saved/progress |
| `refresh_market_quotes` | Server-only; batch quote -> update `stocks` |
| `create_snapshots` | Server-only; hitung kekayaan & portofolio -> upsert snapshot harian |

Aturan RPC:

- Function wajib memeriksa `auth.uid()` dan kepemilikan semua ID yang diberikan (dompet, kategori, goal, transaksi).
- Jangan menerima `user_id` dari argumen client.
- Gunakan `security invoker` bila memungkinkan; jika `security definer`, set `search_path` dan batasi grant.
- Validasi di dalam function: `amount > 0`, dompet asal != tujuan, dompet tidak arsip, lots cukup.
- `wallets.current_balance` diperbarui di transaksi yang sama dengan insert/update/delete transaksi.
- Sediakan fungsi rekonsiliasi untuk menghitung ulang saldo dari `initial_balance` + transaksi.
- Error dikembalikan dengan kode/pesan yang bisa dipetakan ke pesan Indonesia.

## Idempotency dan constraint

- `transactions` memiliki `idempotency_key`; index unik `(user_id, idempotency_key)`.
- Client menghasilkan key per submit form (mis. UUID) dan memakai key yang sama saat retry.
- Constraint penting:
  - `CHECK (amount > 0)`
  - `CHECK (type IN ('income','expense','transfer'))`
  - `CHECK (type <> 'transfer' OR (to_wallet_id IS NOT NULL AND to_wallet_id <> wallet_id))`
  - `CHECK (type = 'transfer' OR category_id IS NOT NULL)`
  - `portfolio_transactions.lots > 0`, `price_per_share >= 0`, `fee >= 0`
  - `watchlist UNIQUE (user_id, symbol)`
  - `stock_price_history UNIQUE (symbol, trade_date)`
  - `net_worth_snapshots UNIQUE (user_id, snapshot_date)`
  - `portfolio_snapshots UNIQUE (user_id, snapshot_date)`
  - `categories` unik per `(user_id, type, lower(name))` untuk yang aktif.

## Index minimum

- `transactions(user_id, occurred_at DESC)`, `(user_id, wallet_id, occurred_at DESC)`, `(user_id, category_id, occurred_at DESC)`, `(user_id, type, occurred_at DESC)`.
- `wallets(user_id, is_archived)`, `categories(user_id, type, is_archived)`.
- `assets(user_id, category)`, `asset_valuations(asset_id, valued_at DESC)`.
- `saving_goals(user_id, status)`, `goal_contributions(goal_id, contributed_at DESC)`.
- `portfolio_transactions(user_id, symbol, transaction_date, created_at)`.
- `dividends(user_id, symbol, payment_date DESC)`.
- `stock_price_history(symbol, trade_date DESC)`.
- `ai_messages(conversation_id, created_at)`, `ai_conversations(user_id, updated_at DESC)`.

## Keamanan aplikasi

- `SUPABASE_SERVICE_ROLE_KEY` hanya di server (market data sync, cron, AI, export). Jangan pernah memakai prefix `NEXT_PUBLIC_` atau mengirim ke client.
- Validasi input ganda: Zod di client dan server; constraint di database.
- Rate limit: AI 30 pesan/hari/pengguna, refresh harga manual 1x/60 detik, export maksimal 10/jam.
- Header keamanan: HTTPS, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, CSP yang kompatibel dengan Next.js.
- Jangan log PII, token, API key, atau nominal mentah di log error. Log terstruktur tanpa data sensitif.
- Backup harian Supabase; PITR bila tersedia. Retensi log aplikasi 30 hari.
- Hapus akun: konfirmasi ketik "HAPUS", hapus auth user (cascade), file Storage, dan data turunan.
- `.env.local` tidak di-commit; sediakan `.env.example` tanpa nilai rahasia.

## Checklist selesai

- [ ] Migrasi, constraint, dan index diperbarui di `supabase/migrations/`.
- [ ] RLS aktif untuk semua tabel baru; policy select/insert/update/delete sesuai kepemilikan.
- [ ] `stocks` dan `stock_price_history` read-only untuk client.
- [ ] Storage policy membatasi path ke `auth.uid()`.
- [ ] Operasi multi-tabel memakai RPC atomik dan validasi kepemilikan.
- [ ] Idempotency key dan constraint unik terpasang.
- [ ] Test RLS dua pengguna lulus, termasuk Storage.
- [ ] Tidak ada secret di client/log; tipe database sudah di-generate ulang.
