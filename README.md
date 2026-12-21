<div align="center">

<img src="src/app/icon.svg" alt="PantauDuit" width="80" height="80" />

# PantauDuit

**Platform manajemen keuangan & investasi pribadi untuk pengguna Indonesia.**

Catat pemasukan, pengeluaran, dan transfer. Pantau dompet, aset, target tabungan, anggaran, dan portofolio saham IDX. Tanya AI Financial Assistant, kelola keuangan bersama, dan unduh laporan PDF/Excel/CSV.

[![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_+_RLS-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com)
[![License](https://img.shields.io/badge/License-MIT-22C58B?style=for-the-badge)](#lisensi)
[![Tests](https://img.shields.io/badge/Tests-90_passing-22C58B?style=for-the-badge&logo=nodedotjs&logoColor=white)](#pengujian)

[Fitur](#fitur) · [Arsitektur](#arsitektur) · [Menjalankan](#menjalankan) · [Environment](#environment) · [Database](#database-supabase) · [Deploy](#deploy-ke-vercel)

</div>

---

## Kenapa PantauDuit?

Sebagian besar aplikasi keuangan berhenti di mencatat. PantauDuit menghubungkan **arus kas harian**, **kekayaan bersih**, **target tabungan**, **anggaran**, dan **portofolio saham IDX** dalam satu mesin hitung deterministik.

- **Angka yang bisa dipercaya** — seluruh perhitungan memakai `decimal.js` dan `NUMERIC`, dihitung deterministik di server, dan dipakai konsisten oleh UI, laporan, AI, dan bot Telegram.
- **Transfer bukan pemasukan** — perpindahan antar dompet tidak menggelembungkan pemasukan atau pengeluaran.
- **Aset tidak dihitung ganda** — kas dan saham ditampilkan sebagai kategori turunan di halaman Aset.
- **Data Anda milik Anda** — semua tabel dilindungi Row Level Security; pengguna hanya dapat mengakses datanya sendiri.

## Fitur

| Modul | Kemampuan |
| --- | --- |
| **Dashboard** | KPI kekayaan bersih, pemasukan, pengeluaran, arus kas, grafik kekayaan 90 hari, arus kas 6 bulan, komposisi kategori, target, portofolio, transaksi terbaru, dan daftar "Perlu Perhatian". |
| **Transaksi** | Pemasukan, pengeluaran, transfer; filter jenis/dompet/kategori/bulan/pencarian; pagination; lampiran struk; idempotency key; export struk PDF. |
| **Statistik** | 7 preset periode + rentang kustom (maks 5 tahun), pembanding periode setara, tren, breakdown kategori, heatmap aktivitas, peringatan overspending & lonjakan kategori, ringkasan bulanan/tahunan. |
| **Dompet** | Daftar & detail dengan riwayat saldo (1M/3M/6M/ALL), transfer, edit, arsip, hapus aman (dompet bertransaksi hanya bisa diarsipkan). |
| **Anggaran** | Batas pengeluaran per kategori atau total bulanan, progres, peringatan mendekati/melebihi batas. |
| **Aset** | Aset non-kas per kategori, valuasi manual append-only, profil likuiditas, ringkasan perolehan vs nilai kini. |
| **Investasi** | Portofolio saham IDX (lots, avg cost termasuk fee beli, unrealized/realized P/L, dividen, alokasi, performa), watchlist, riwayat, detail saham dengan grafik harga. Tab Emas: harga per gram (gold-api.com + Yahoo Finance, konversi USD/oz → IDR/gram), riwayat harga, valuasi otomatis. Harga saham realtime via Yahoo Finance (polling 30 detik, cache, circuit breaker, single-flight). |
| **Target Tabungan** | Target, kontribusi (earmark — tidak mengurangi saldo dompet), progres, proyeksi, pengingat deadline, arsip. |
| **Ruang Bersama** | Workspace keuangan kolaboratif: peran owner/admin/member/viewer, alur persetujuan transaksi (pending → approved), kontribusi per anggota, undangan lewat tautan. |
| **Pengingat** | Pengingat sekali/berulang (mingguan/bulanan), jatuh tempo berikutnya, notifikasi Telegram. |
| **AI Assistant** | 10 tool deterministik, guardrail (topik luar, prompt injection, saran investasi, PII), kuota 30 pesan/hari WIB, streaming NDJSON, riwayat percakapan, fallback lokal 7 pertanyaan baku, deteksi anomali pengeluaran. |
| **Laporan** | Pratinjau dan export PDF, Excel (8 sheet), CSV (BOM UTF-8); batas 10.000 baris; angka konsisten dengan UI. |
| **Bot Telegram** | Perintah `/ringkasan`, `/saldo`, `/anggaran`, `/pengingat`, `/bantuan`, pengingat otomatis via cron, dan Telegram Mini App. |
| **Settings** | Profil & avatar, kategori (termasuk arsip), preferensi privasi, keamanan (ubah/hapus akun dengan konfirmasi `HAPUS`), status integrasi. |
| **Mode Privasi** | Satu klik menyamarkan semua nominal (termasuk sumbu & tooltip grafik) menjadi `Rp••••••` dan bertahan setelah reload. |

## Tech Stack

| Lapisan | Teknologi |
| --- | --- |
| **Framework** | Next.js 16 (App Router, Server Actions, Proxy), React 19 |
| **Bahasa** | TypeScript strict |
| **UI** | Tailwind CSS 4, shadcn/ui (base-nova), Lucide React, Recharts, Plus Jakarta Sans, next-themes |
| **Backend & Data** | Supabase (PostgreSQL, Auth, RLS, Storage, RPC atomik) |
| **Validasi & Form** | Zod 4, React Hook Form |
| **Keuangan** | decimal.js, date-fns |
| **Laporan** | jsPDF + jspdf-autotable, ExcelJS, CSV |
| **AI** | Vercel AI SDK (OpenAI-compatible / Gemini), fallback deterministik lokal |
| **Pasar** | Yahoo Finance, gold-api.com, open.er-api.com (FX USD/IDR) |
| **Testing** | Node.js Test Runner + tsx |

## Arsitektur

```mermaid
flowchart LR
    subgraph Client["Browser / Telegram"]
        UI["Next.js UI<br/>(App Router + Tailwind)"]
        TG["Telegram Bot<br/>& Mini App"]
    end

    subgraph Server["Next.js Server"]
        Proxy["proxy.ts<br/>sesi & proteksi rute"]
        Actions["Server Actions<br/>finance & workspace"]
        API["API Routes<br/>AI · Export · Market · Cron · Telegram"]
        Engine["Mesin Deterministik<br/>finance · portfolio · analytics · export"]
    end

    subgraph External["Layanan Eksternal"]
        SB[("Supabase<br/>Postgres · Auth · Storage<br/>RLS · RPC atomik")]
        Market["Yahoo Finance<br/>gold-api · FX"]
        LLM["LLM Opsional<br/>Gemini / OpenAI-compatible"]
    end

    UI --> Proxy --> Actions --> Engine
    UI --> API --> Engine
    TG --> API
    Actions --> SB
    API --> SB
    API --> Market
    API --> LLM
```

**Prinsip inti:** angka keuangan dihitung deterministik di server, bukan oleh LLM. AI hanya membacakan angka dari tool. Uang memakai `NUMERIC` + `decimal.js`, bukan float.

## Menjalankan

**Prasyarat:** Node.js 20+ (diuji di Node 24), npm, dan proyek Supabase.

```bash
# 1. Clone & install
git clone https://github.com/eKyyTRY/percatatan-keuangan.git
cd percatatan-keuangan
npm install

# 2. Siapkan environment
cp .env.example .env.local
# isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY

# 3. Jalankan migrasi Supabase (lihat bagian Database)

# 4. Jalankan aplikasi
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000), daftar akun baru, lalu selesaikan onboarding (profil → dompet → transaksi pertama).

> Aplikasi membutuhkan kredensial Supabase. Tanpa itu halaman auth menampilkan catatan mode lokal, tetapi fitur utama tidak dapat dipakai.

### Skrip

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Server pengembangan Next.js |
| `npm run build` | Build produksi |
| `npm run start` | Menjalankan hasil build |
| `npm run lint` | ESLint |
| `npm run lint:type` | Audit tipografi (minimum 12 px) |
| `npx tsc --noEmit` | Typecheck TypeScript strict |
| `npm test` | Unit test (90 test) |
| `npm run telegram:setup -- <url>` | Daftarkan webhook & menu bot Telegram |

## Environment

Salin `.env.example` ke `.env.local`. **Jangan pernah commit `.env.local` atau nilai rahasia.**

| Variabel | Wajib | Fungsi |
| --- | :---: | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Ya | URL proyek Supabase (client & server) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Ya | Anon key Supabase untuk Auth & query ber-RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Server | Cron, sinkronisasi pasar, hapus akun. Tanpa prefix `NEXT_PUBLIC_` |
| `MARKET_DATA_PROVIDER` | Tidak | `yahoo` (default), `mock`, atau `provider` (berbayar) |
| `MARKET_DATA_API_KEY`, `MARKET_DATA_BASE_URL` | Tidak | Kredensial adapter penyedia berbayar |
| `MARKET_DATA_CACHE_TTL_SECONDS` | Tidak | TTL cache harga saham di server (default 300 detik) |
| `YAHOO_FINANCE_BASE_URL`, `GOLD_API_URL`, `FX_API_URL` | Tidak | Override endpoint data pasar |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Tidak | LLM Gemini untuk AI Assistant |
| `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` | Tidak | LLM OpenAI-compatible; tanpa kunci memakai ringkasan otomatis |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | Tidak | Bot Telegram (server) |
| `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME`, `NEXT_PUBLIC_APP_URL` | Tidak | Tautan bot & Mini App di client |
| `TELEGRAM_WEBHOOK_SECRET` | Tidak | Secret header webhook Telegram |
| `CRON_SECRET` | Cron | Bearer token untuk `/api/cron/*` |

## Database Supabase

Migrasi berada di `supabase/migrations/` dan dijalankan berurutan:

| Urutan | File | Isi |
| :---: | --- | --- |
| 1 | `20261220000100_schema.sql` | Tabel, view `portfolio_holdings`, constraint, index, trigger `updated_at`, trigger `handle_new_user` |
| 2 | `20261220000200_rls.sql` | RLS di semua tabel, policy `auth.uid()`, bucket privat `receipts` & `avatars` |
| 3 | `20261220000300_rpc.sql` | RPC atomik transaksi, transfer, portofolio, target, snapshot, `claim_market_refresh` |
| 4 | `20261220000400_sync.sql` | Kolom tambahan, RPC sinkronisasi dompet/kategori/target/aset, `is_demo_mode()` |
| 5 | `20261220000500_workspaces.sql` | Skema ruang bersama, anggota, undangan, transaksi pending/approval |
| 6 | `20261220000600_workspace_kind_label.sql` | Label jenis ruang khusus |
| 7 | `20261220000700_budgets_reminders_telegram.sql` | Anggaran, pengingat, tautan akun Telegram |
| 8 | `20261220000800_storage_policies_fix.sql` | Perbaikan policy Storage |

Dengan Supabase CLI:

```bash
supabase start
supabase db reset   # menjalankan semua migrasi + supabase/seed.sql
```

Atau jalankan file migrasi secara manual lewat SQL Editor/psql, lalu `supabase/seed.sql` (10 saham master IDX + riwayat harga simulasi 90 hari).

Daftarkan `<origin>/auth/callback` di **Supabase → Authentication → URL Configuration → Redirect URLs** untuk localhost maupun produksi.

## Bot Telegram

Bot memakai webhook `/api/telegram/webhook` dan aktif untuk akun cloud (Supabase). Setelah deploy HTTPS:

```bash
npm run telegram:setup -- https://domain-pantauduit.vercel.app
```

Tautkan akun dari **Settings → Pengingat → Buat kode penautan**, lalu buka tautan Telegram atau kirim `/start KODE` ke bot. Jadwalkan cron harian ke `/api/cron/notifications` dengan header `Authorization: Bearer <CRON_SECRET>` untuk pengingat otomatis.

## Struktur Proyek

```text
src/
  app/
    (app)/              # Rute ber-auth: dashboard, transactions, statistics, wallets, assets,
                        # investments, saving-goals, shared, assistant, reports, settings
    api/                # AI chat, export PDF/XLSX/CSV, market quotes/history/refresh,
                        # receipts, account delete, telegram webhook, cron
    login, register, forgot-password, reset-password, onboarding, auth/callback
  proxy.ts              # Refresh cookie Supabase + proteksi rute (Next.js 16 Proxy)
  components/
    app/                # App shell, dialog transaksi/dompet/portofolio/target/workspace,
                        # assistant workspace, budget section, reminders
    ui/                 # Komponen shadcn/ui (base-nova)
    charts.tsx, controls.tsx, money.tsx, kpi-card.tsx, states.tsx
  lib/
    finance.ts          # Saldo dompet, kekayaan bersih, ringkasan, anggaran, peringatan
    portfolio.ts        # Lots, avg cost, P/L, simulasi, staleness harga
    analytics.ts        # Rentang & pembanding periode, tren, heatmap, peringatan
    workspace.ts        # Ruang bersama, peran, approval transaksi
    reminders.ts        # Pengingat berulang & jatuh tempo
    receipt.ts          # Struk transaksi PDF
    ai/                 # Tools, guardrails, fallback lokal, provider LLM
    export/             # Data laporan, PDF, XLSX, CSV, nama file
    market-data/        # Adapter Yahoo/gold/mock, cache, circuit breaker
    supabase/           # Client browser/server/admin, repository, auth, import
    telegram*.ts        # Bot Telegram, Mini App, data perintah
supabase/
  migrations/           # Skema, RLS, RPC atomik, workspace, anggaran, pengingat
  seed.sql              # Master saham IDX + riwayat harga simulasi
tests/                  # 15 file unit test (90 test)
scripts/                # Setup Telegram & audit tipografi
```

## Pengujian

```bash
npm test          # 90 unit test, 0 gagal
npm run lint
npx tsc --noEmit
npm run build
```

Cakupan unit test: parser & format nominal, mesin keuangan, portofolio (avg cost, P/L, lots), analitik, anggaran, AI & guardrail, anomali, export & konsistensi laporan, struk PDF, data pasar (Yahoo, emas, FX, mock), ruang bersama, pengingat, Telegram & Mini App, serta sinkronisasi Supabase.

Verifikasi browser (Playwright, Chrome headless) pada 360 / 768 / 1440 px mencakup: tanpa horizontal overflow, tanpa teks < 12 px, tanpa error console, alur daftar & onboarding, mode privasi, tambah transaksi, pembelian saham, AI Assistant, dan unduhan CSV/PDF/XLSX.

> Belum terotomasi di repo: integration test RPC/rollback/idempotency dan uji RLS dua pengguna terhadap instance Supabase sungguhan.

## Deploy ke Vercel

1. Import repo di [vercel.com/new](https://vercel.com/new) — preset **Next.js** terdeteksi otomatis.
2. Tambahkan environment variables (minimal `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`; tambahkan `SUPABASE_SERVICE_ROLE_KEY` dan `CRON_SECRET` untuk cron & admin).
3. Deploy — Vercel menjalankan `npm run build`.
4. Jalankan migrasi Supabase dan daftarkan URL produksi di Redirect URLs.
5. Opsional: daftarkan webhook Telegram dengan `npm run telegram:setup -- https://domain-anda.vercel.app`.

## Dokumentasi

- [`PRD-PantauDuit.md`](PRD-PantauDuit.md) — sumber kebenaran requirement produk
- [`DESIGN.md`](DESIGN.md) — arah desain, token warna, tipografi, pola UI
- [`AGENTS.md`](AGENTS.md) — panduan kontribusi & standar kualitas
- [`PROMPT-CatatDuit.md`](PROMPT-CatatDuit.md) — prompt implementasi

## Lisensi

MIT — bebas dipakai, dimodifikasi, dan didistribusikan.
