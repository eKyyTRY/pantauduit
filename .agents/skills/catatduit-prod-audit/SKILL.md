---
name: catatduit-prod-audit
description: Audit menyeluruh sebelum PantauDuit masuk produksi: keamanan (auth, RLS, admin, pembayaran Duitku, voucher, Telegram, AI, secrets, header), performa (bundle, query, index, cache, Core Web Vitals), keandalan operasional (migrasi, backup, cron, webhook, monitoring, rollback), serta kelengkapan produk, aksesibilitas, responsif, dan kepatuhan. Menghasilkan temuan berlabel P0/P1/P2 dengan bukti dan verdict go/no-go.
---

# PantauDuit - Audit Pra-Produksi

Gunakan skill ini sebelum deploy ke produksi atau setelah perubahan besar (admin, pembayaran, voucher, notifikasi, Telegram, AI, RLS). Audit harus berbasis bukti: setiap temuan menyebut file:line atau output perintah. Jangan menyatakan aman tanpa memeriksa.

Sumber konteks: `PRD-CatatDuit.md`, `DESIGN.md`, `AGENTS.md`, `.agents/skills/catatduit-fullstack`, `catatduit-supabase`, `catatduit-market-data`, `catatduit-ai`, `catatduit-reports`, `catatduit-testing`.

## 1. Aturan audit

- Jangan pernah menulis nilai secret ke laporan, chat, atau commit. Cukup sebut nama variabel dan file.
- Jangan menjalankan uji destruktif ke produksi (hapus akun, refund nyata, mark paid, webhook palsu ke prod) tanpa izin eksplisit pengguna.
- Setiap temuan wajib punya: ID, severity, area, bukti (file:line / perintah + output ringkas), dampak, langkah perbaikan, cara verifikasi.
- Jangan mengklaim "sudah diperbaiki" sebelum perintah verifikasi di §2 dijalankan ulang dan lolos.
- Bedakan fakta (terbukti dari kode/output) dan asumsi (perlu dicek di dashboard/VPS). Tandai asumsi dengan jelas.

### Severity

| Level | Arti | Contoh | Gerbang rilis |
| --- | --- | --- | --- |
| P0 | Blocker, data/uang/akun berisiko | RLS bocor, service role di client, bypass pembayaran, webhook tanpa verifikasi, secret ter-commit | Wajib nol sebelum prod |
| P1 | Risiko tinggi / fitur inti rusak | Rate limit tidak ada di endpoint sensitif, N+1 parah di dashboard, cron tanpa auth, admin tanpa role check, migrasi tidak idempoten | Wajib diperbaiki atau diterima tertulis |
| P2 | Perbaikan penting, tidak blocker | Bundle besar, index kurang, copy menyesatkan, aksesibilitas minor | Boleh masuk backlog dengan pemilik |
| P3 | Nice to have | Refactor, optimasi mikro | Backlog |

## 2. Baseline otomatis (wajib jalan dulu)

```bash
npx tsc --noEmit
npm run lint
npm run lint:type
npm test
npm run build
npm audit --omit=dev
```

Catat hasil dan waktu. Lalu jalankan pemeriksaan cepat:

```bash
# Secret hardcoded / bocor ke client
rg -n "SUPABASE_SERVICE_ROLE_KEY|DUITKU_API_KEY|TELEGRAM_BOT_TOKEN|CRON_SECRET|MARKET_DATA_API_KEY|OPENAI_API_KEY|sk-[A-Za-z0-9]" src next.config.ts public .env.example

# Env NEXT_PUBLIC_* (semua terekspos ke browser, pastikan tidak sensitif)
rg -n "NEXT_PUBLIC_" src .env.example

# console.log / debug sisa
rg -n "console\.(log|debug)|debugger|TODO|FIXME|HACK" src

# Route tanpa pengecekan auth yang jelas (review manual tiap file)
find src/app/api -name "route.ts" | sort

# Halaman admin & proxy
rg -n "ADMIN_PANEL_PATH|ADMIN_API_BASE|panel-pd7k4x|requireAdmin|requireSuperAdmin|getAdminContext" src
```

Periksa juga `.gitignore` (pastikan `.env*` tidak ter-commit; `.env.example` hanya nama variabel) dan riwayat git untuk secret (`git log --all -- .env*`).

## 3. Audit keamanan

### 3.1 Auth, sesi, dan route

- `src/proxy.ts`: hanya prefix di `PROTECTED_PREFIXES` yang diarahkan ke `/login`; path tak dikenal harus 404. Pastikan prefix admin (`/panel-pd7k4x`) terlindungi.
- Semua server action/route sensitif memakai sesi server (`getSupabaseServerClient` / `requireRouteAuth` / `getAdminContext`), bukan `user_id` dari body.
- Email verification & onboarding guard berjalan konsisten di route yang membutuhkan akun aktif.
- Suspend akun (`ban_duration`) benar-benar memblokir login dan request API.
- Cookie/sesi memakai default aman Supabase; cek `Secure`, `HttpOnly`, `SameSite` di produksi (HTTPS).

### 3.2 Supabase, RLS, dan isolasi service role

Untuk setiap tabel di `supabase/migrations/`:

- RLS aktif (`alter table ... enable row level security`).
- Tabel milik pengguna punya policy select/insert/update/delete dengan `auth.uid() = user_id` (atau via workspace membership yang benar).
- Tabel sensitif (`admin_users`, `admin_audit_logs`, `vouchers`, `voucher_redemptions`, `feature_flags`, `user_admin_notes`, `notification_templates`, `notifications` tulis, `notification_reads` milik orang lain) **revoke** dari `anon`/`authenticated` dan hanya service role.
- Storage bucket `receipts`/`avatars`: policy per folder `user_id`, tidak bisa baca file pengguna lain.
- RPC `security definer` memakai `set search_path = public`, memvalidasi pemilik data, dan `revoke execute` dari `public/anon/authenticated` bila khusus service role (contoh: `claim_voucher`, `confirm_voucher_redemption`, `release_voucher_redemption`).
- Uji dua pengguna (A dan B) untuk SELECT/INSERT/UPDATE/DELETE dan RPC. Jika tidak bisa dijalankan, tandai sebagai asumsi yang harus diuji.
- Pastikan `SUPABASE_SERVICE_ROLE_KEY` hanya dipakai di file server (`src/lib/supabase/admin.ts`), tidak pernah di komponen `"use client"`.

### 3.3 Panel admin

- Semua mutasi memakai `requireSuperAdmin()` (role + MFA + rate limit); baca memakai `getAdminContext()`.
- `admin_users` punya role `super_admin`/`support`, `is_active`, `mfa_required`; tidak bisa menurunkan/menonaktifkan/menghapus super admin aktif terakhir.
- 2FA TOTP: `mfa_required` hanya bisa diaktifkan jika faktor terverifikasi ada; layout menahan sesi AAL1 di `AdminMfaGate`; aksi verifikasi tercatat di audit.
- Audit log append-only (trigger menolak UPDATE/DELETE), tidak ada data sensitif (secret, token) di `details`.
- Rate limit mutasi admin berjalan (catatan: in-memory per instance — untuk multi-instance VPS/serverless pertimbangkan penyimpanan bersama seperti Redis/Postgres).
- Path admin rahasia tidak diindeks (`robots noindex`), tidak ditautkan dari halaman publik, dan `/admin` lama 404.
- Pratinjau pengguna tidak menampilkan data keuangan pribadi dan setiap akses tercatat (`user.preview`).

### 3.4 Pembayaran Duitku & voucher

- Callback webhook memverifikasi signature/MD5 Duitku, mencocokkan `merchantOrderId` dan nominal, idempoten (status paid tidak memicu aktivasi ganda).
- Nominal yang dibayar dicek terhadap `payment_orders.amount` (termasuk setelah diskon voucher), bukan harga katalog.
- Voucher: validasi di server saat preview (`/api/payments/voucher`) dan saat create (`/api/payments/create`), rate limit percobaan, cek kuota total/per pengguna secara atomik di RPC `claim_voucher` (`for update`), voucher khusus pengguna (`assigned_user_id`), rilis reservasi saat gagal/expired/canceled, konfirmasi saat lunas.
- Voucher 100% (`amount = 0`) mengaktifkan langganan tanpa Duitku tetapi tetap lewat jalur status yang sama dan tercatat audit.
- Refund hanya untuk order paid, alasan wajib, menurunkan langganan, dan rollback order jika update langganan gagal.
- `DUITKU_API_KEY`, `DUITKU_MERCHANT_CODE`, `CRON_SECRET` hanya di server. URL callback memakai domain produksi HTTPS.
- Uji manual/sandbox: sukses, gagal, expired, nominal dimanipulasi, replay callback, voucher habis, voucher user lain.

### 3.5 Telegram

- Webhook memverifikasi `X-Telegram-Bot-Api-Secret-Token` (atau secret yang disepakati) dan menolak request tanpa secret.
- Akses bot digerbang paket (`telegramAccess`) + feature flag `telegram_bot` di action, webhook, dan cron.
- `/start CODE` hanya menautkan kode valid yang belum kedaluwarsa; user tidak bisa menautkan chat ke akun orang lain.
- Mode privasi menyamarkan nominal di pesan bot; data pengguna lain tidak pernah ikut terbaca.
- Rate limit per chat/user; tidak membocorkan stack trace/error internal ke chat.

### 3.6 AI Assistant

- Angka berasal dari tool/engine deterministik, LLM tidak menghitung ulang saldo.
- Guardrail menolak topik di luar keuangan, data kurang, prompt injection; PII disanitasi sebelum dikirim ke provider.
- Kuota bulanan (`usage_events`) dicek di server; feature flag `ai_assistant` dihormati; tidak ada API key LLM di client.
- Fallback berjalan saat provider error/timeout; jawaban tidak menjanjikan return.
- Uji 7 pertanyaan baku + prompt injection + pertanyaan data kosong (lihat `catatduit-ai`).

### 3.7 Input, header, dan hardening web

- Semua input server action/route divalidasi Zod; batas panjang string, UUID, URL (`href` notifikasi hanya `/` atau http(s), bukan `//`), nominal integer.
- Header keamanan di `next.config.ts`: CSP, HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy. Pastikan CSP produksi tidak memuat `'unsafe-eval'` dan mengizinkan domain Supabase/Google/Telegram yang dipakai.
- CSV/Excel export: aman dari formula injection (`=`, `+`, `-`, `@`), `Content-Disposition: attachment`, `Cache-Control: no-store`, dan hanya bisa diakses admin.
- Error ke client tidak membocorkan SQL/pesan internal; log server tidak memuat token/secret/PII berlebih.
- Dependensi: review `npm audit --omit=dev`; jangan upgrade mayor tanpa build + test ulang.

## 4. Audit performa

- Ukur build: perhatikan ukuran First Load JS tiap route di output `npm run build`; route admin dan landing publik harus proporsional.
- Pastikan halaman berat (dashboard, statistik, laporan, portofolio) tidak mengirim data yang tidak perlu ke client; gunakan Server Component untuk data yang tidak butuh interaksi.
- Chart (Recharts) hanya di client component yang memang butuh; pertimbangkan dynamic import untuk halaman admin/analitik.
- Database:
  - Cek query yang mengambil semua baris (mis. `loadAuthUsers` loop 1000 per halaman, `loadAdminPaymentOrders` limit 200) — pastikan ada batas wajar dan index.
  - Index pada kolom yang sering difilter: `payment_orders(status, created_at)`, `payment_orders(paid_at)`, `vouchers(code)`, `voucher_redemptions(voucher_id, status)`, `admin_audit_logs(created_at/action/target_id)`, `notifications(is_active, target_type)`, `notification_reads(notification_id)`, `usage_events(user_id, kind, created_at)`, `subscriptions(current_period_end)`.
  - Hindari N+1 di halaman admin (mis. `loadAdminTeam` memanggil `listFactors` per admin; `loadNotificationReaders` memuat semua auth users — catat sebagai P2 jika admin/user banyak).
  - Halaman publik (landing/pricing) sedapat mungkin static; halaman app dinamis sesuai kebutuhan sesi.
- Cache & biaya: cache harga saham di server dengan TTL; rate limit in-memory tidak efektif lintas instance; pertimbangkan cache HTTP untuk aset statis.
- Aset: gambar/font dioptimalkan, tidak ada file besar di `public/`, favicon/manifest valid.
- Ukur Core Web Vitals (Lighthouse) untuk `/`, `/pricing`, `/dashboard`, `/login` di mobile 360 px dan desktop 1440 px; target LCP < 2,5 dtk, CLS < 0,1.
- Load test ringan (opsional, bukan prod): endpoint publik dan webhook dengan request berulang untuk memastikan rate limit dan error handling.

## 5. Audit keandalan & operasional produksi

- **Migrasi**: urutan file `supabase/migrations/` konsisten; aman dijalankan di database yang sudah berisi data; `claim_voucher` dan migrasi admin tidak merusak data lama; siapkan rencana rollback (backup sebelum migrasi).
- **Backup**: aktifkan backup harian/PITR Supabase; uji restore minimal sekali; backup file Storage.
- **Env produksi**: daftar variabel (tanpa nilai) dan pastikan semuanya ada di VPS/runner: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_APP_URL`, `DUITKU_*`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `CRON_SECRET`, `MARKET_DATA_*`, LLM key, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_REGISTRATION_ENABLED` bila dipakai.
- **Deploy VPS** (lihat memory proyek): `pantauduit.service` port 3001 di belakang nginx, HTTPS aktif, `npm run build` + restart service, health check, log journalctl. Pastikan unit notifikasi/cron memakai EnvironmentFile yang benar dan timer aktif dijadwalkan.
- **Cron**: endpoint `/api/cron/notifications` dilindungi `CRON_SECRET`; jadwal berjalan; pengingat langganan berakhir membuat notifikasi tanpa duplikat.
- **Webhook**: URL produksi Duitku dan Telegram sudah diarahkan ke domain HTTPS; secret diset; uji event nyata/sandbox; retry idempoten.
- **Monitoring**: uptime check `/api/status` (atau health endpoint), alert error 5xx, pantau order pending menumpuk, pantau kuota AI/Telegram, log terpusat/rotasi.
- **Rollback**: simpan rilis sebelumnya, dokumentasikan langkah rollback aplikasi + migrasi (forward-fix bila kolom baru).

## 6. Kelengkapan produk, UX, dan kepatuhan

- Alur inti: register → verifikasi email → onboarding → transaksi/dompet → dashboard → laporan → langganan/voucher → pembayaran → status. Uji tanpa jalan buntu.
- Konsistensi paket & harga: fitur yang dikunci di UI sama dengan server (`telegramAccess`, AI, laporan), copy landing/pricing/FAQ tidak menjanjikan fitur gratis yang sebenarnya berbayar.
- Mode lokal (localStorage) tetap jalan tanpa Supabase; data demo berlabel `is_demo = true`; tidak ada data keuangan nyata di test/screenshot.
- Responsif: cek 360, 768, 1440 px untuk halaman publik, app, checkout, dan panel admin; tidak ada overflow horizontal; target sentuh ≥ 44 px.
- Aksesibilitas: label form, fokus terlihat, kontras token, dialog punya judul/deskripsi, tombol ikon punya `aria-label`, `prefers-reduced-motion` dihormati.
- Tipografi: tidak ada teks < 12 px (`npm run lint:type`).
- Legal & privasi: halaman syarat & kebijakan privasi tersedia dan ditautkan; jelaskan data yang dikirim ke AI/market data; mekanisme hapus akun/ekspor data berfungsi; cookie/analytics sesuai kebutuhan.
- SEO & keamanan informasi: admin `noindex`, sitemap/robots publik benar, metadata/OG valid, tidak ada halaman debug/route uji yang terbuka.
- Notifikasi: pengguna hanya melihat notifikasi target-nya; tandai dibaca berfungsi; pengumuman admin tidak bisa disisipi HTML/script (render teks biasa).

## 7. Format laporan audit

Gunakan tabel berikut di akhir audit:

```markdown
## Ringkasan
- Verdict: GO / NO-GO (alasan 1 kalimat)
- Baseline: tsc OK/GAGAL · lint OK/GAGAL · test x/y · build OK/GAGAL · audit vuln: n
- Jumlah temuan: P0: n · P1: n · P2: n · P3: n

## Temuan
| ID | Severity | Area | Bukti | Dampak | Perbaikan | Status |
| --- | --- | --- | --- | --- | --- | --- |
| SEC-01 | P1 | Admin rate limit | file:line | ... | ... | Terbuka |

## Checklist manual yang belum bisa diverifikasi
- [ ] Uji RLS dua pengguna di Supabase
- [ ] Uji callback Duitku sandbox
- [ ] Cek backup/restore Supabase
- [ ] Lighthouse produksi
```

### Gerbang GO/NO-GO

- GO jika: P0 = 0, tidak ada P1 terbuka tanpa persetujuan tertulis, baseline hijau, migrasi sudah diterapkan dan diuji, webhook + env produksi terverifikasi, backup aktif.
- NO-GO jika: ada P0, baseline merah, migrasi belum jalan, secret bocor, atau webhook pembayaran belum terverifikasi di domain produksi.
