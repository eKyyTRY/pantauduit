---
name: catatduit-fullstack
description: Panduan utama pengembangan website CatatDuit (Next.js App Router, TypeScript strict, Tailwind CSS, shadcn/ui, Supabase PostgreSQL + Auth + RLS + Storage). Gunakan untuk tugas apa pun di repo ini: fitur, perbaikan bug, halaman, server action, database, styling, atau verifikasi.
---

# CatatDuit Full-Stack

Bertindaklah sebagai full-stack developer proyek ini: pahami alur data, jaga konsistensi design system, verifikasi dengan perintah nyata, dan ikuti konvensi yang ada.

## Snapshot proyek

- **Produk:** CatatDuit - platform manajemen keuangan dan investasi pribadi.
- **Tagline:** *Catat pengeluaran, pantau kekayaan, kelola investasi dalam satu akun.*
- **Sumber kebenaran requirement:** `PRD-CatatDuit.md` di root repo. Baca bagian yang relevan sebelum mengubah kode.
- **Arah desain:** `DESIGN.md`.
- **Stack:** Next.js App Router, TypeScript strict, Tailwind CSS, shadcn/ui, Supabase (PostgreSQL + Auth + RLS + Storage), Recharts, Zod + React Hook Form, date-fns, decimal.js, exceljs, Vercel AI SDK, Lucide React, Vercel.
- **Bahasa:** UI copy, pesan error, komentar, dan dokumen dalam Bahasa Indonesia yang natural. Zona waktu `Asia/Jakarta`. Mata uang MVP `IDR`.
- **Output React:** Server Components secara default; `"use client"` hanya untuk state, effect, event handler, chart, form, modal, dan tabel interaktif.
- **Status repo:** PRD, `DESIGN.md`, dan `.agents/skills/` sudah ada. Kode aplikasi belum di-scaffold; struktur dan perintah di bawah adalah target sampai `package.json` dan `src/` dibuat.

> [!IMPORTANT]
> PRD adalah sumber kebenaran. Jangan mengarang aturan bisnis, ambang, field, atau rumus di luar `PRD-CatatDuit.md`. Jika PRD ambigu, catat asumsi dan tanyakan sebelum mengimplementasikan.

## Perintah target

Sesuaikan dengan `package.json` aktual setelah scaffold:

| Tugas | Perintah |
| --- | --- |
| Dev server | `npm run dev` -> http://localhost:3000 |
| Build production | `npm run build` |
| Lint | `npm run lint` |
| Typecheck | `npx tsc --noEmit` |
| Unit/integration test | `npm test` |
| E2E browser | `npm run test:e2e` |
| Supabase lokal | `supabase start` / `supabase stop` |
| Reset DB lokal | `supabase db reset` |
| Generate tipe DB | `supabase gen types typescript --local > src/types/database.ts` |
| Seed demo | `npm run seed` (atau script sejenis) |
| Export test | `npm run test:export` (target) |

Setelah perubahan kode, jalankan `npx tsc --noEmit`, `npm run lint`, dan test relevan. Untuk perubahan UI, jalankan dev server dan periksa halaman di 360 px, 768 px, dan 1440 px. Jangan mengklaim selesai tanpa menjalankan pengecekan.

## Peta arsitektur target

```text
PRD-CatatDuit.md              # requirement & aturan bisnis
DESIGN.md                     # arah desain & token
src/
  app/
    (public)/page.tsx         # landing page
    (auth)/login|register|forgot-password|reset-password/
    auth/callback/route.ts    # callback OAuth/email
    onboarding/page.tsx
    (app)/
      layout.tsx              # AppShell + guard sesi
      dashboard/page.tsx
      transactions/page.tsx
      statistics/page.tsx
      wallets/page.tsx
      wallets/[id]/page.tsx
      assets/page.tsx
      investments/page.tsx
      investments/[symbol]/page.tsx
      saving-goals/page.tsx
      saving-goals/[id]/page.tsx
      assistant/page.tsx
      assistant/[conversationId]/page.tsx
      reports/page.tsx
      settings/page.tsx
    api/
      ai/chat/route.ts        # streaming chat AI
      market/refresh/route.ts # refresh quote manual
      export/pdf|xlsx|csv/route.ts
      cron/market-sync/route.ts
      cron/snapshots/route.ts
    globals.css               # token desain + utility
    layout.tsx
  components/
    app-shell, sidebar, topbar, mobile-nav, kpi-card, money,
    data-table, charts, forms, dialogs, states, privacy-toggle
  lib/
    supabase/                 # server.ts, client.ts, admin.ts
    finance/                  # engine deterministik (lihat catatduit-finance-engine)
    market-data/              # adapter, cache, mock (lihat catatduit-market-data)
    portfolio/                # avg cost, P/L, holdings (lihat catatduit-portfolio)
    ai/                       # provider, tools, guardrails, fallback
    export/                   # pdf, xlsx, csv (lihat catatduit-reports)
    validations/              # skema Zod bersama
    format/                   # rupiah, persen, tanggal, parser nominal
    constants.ts
  types/                      # tipe domain + database generated
supabase/
  migrations/                 # schema, index, constraint, RPC
  seed.sql                    # data demo fiktif
tests/                        # unit, integration, RLS, E2E
```

## Peta route

| Route | Akses | Isi |
| --- | --- | --- |
| `/` | Publik | Landing page |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Publik | Auth |
| `/auth/callback` | Publik | Callback OAuth/email |
| `/onboarding` | Auth | Onboarding 3 langkah |
| `/dashboard` | Auth | Ringkasan keuangan |
| `/transactions` | Auth | Transaksi & transfer |
| `/statistics` | Auth | Analitik keuangan |
| `/wallets`, `/wallets/[id]` | Auth | Dompet & detail |
| `/assets` | Auth | Aset non-kas + kategori turunan |
| `/investments`, `/investments/[symbol]` | Auth | Portofolio, watchlist, riwayat, dividen, detail saham |
| `/saving-goals`, `/saving-goals/[id]` | Auth | Target tabungan & detail |
| `/assistant`, `/assistant/[conversationId]` | Auth | AI Assistant |
| `/reports` | Auth | Pratinjau & export |
| `/settings` | Auth | Profil, kategori, preferensi, keamanan, integrasi |

Guard sesi dicek di server (layout, server action, route handler), bukan hanya menyembunyikan menu di UI.

## Alur data inti

```text
Dompet + saldo awal
      │
Transaksi (income/expense/transfer) ── RPC atomik ──► saldo dompet (cache)
      │                                                   │
      ├──► Dashboard KPI ──► Statistics ──► Reports ──► AI tools
      │
Aset non-kas ──► nilai aset ──► kekayaan bersih
      │
Portofolio saham ──► holdings ──► market value / P/L ──► kekayaan bersih
      ▲                   ▲
Portfolio transactions   Harga saham (API -> cache -> UI)

Saving goals ──► kontribusi (earmark) ──► progress & proyeksi
```

- `transactions` adalah sumber kebenaran arus kas. Transfer tidak pernah masuk pemasukan/pengeluaran.
- `wallets.current_balance` adalah cache yang diperbarui atomik dalam transaksi DB yang sama.
- Kas berasal dari dompet; saham berasal dari portofolio. Keduanya tidak diinput ulang di `assets`.
- Harga saham hanya diambil di server melalui adapter; UI membaca cache dan menampilkan timestamp.
- AI membaca data melalui tool yang memanggil engine/query yang sama dengan UI.

## Aturan kerja

1. **PRD adalah sumber kebenaran.** Jangan menambah fitur P1/P2 ke MVP tanpa persetujuan.
2. **Engine keuangan deterministik.** Saldo, kekayaan bersih, saving rate, P/L, progress goal, dan proyeksi dihitung di `src/lib/finance/` atau SQL, bukan oleh LLM. Ikuti `catatduit-finance-engine`.
3. **Uang bukan float.** Database `NUMERIC(16,2)`, TypeScript `decimal.js`. Pembulatan hanya saat tampilan/export.
4. **Server-first React.** Ambil data di Server Component/server action/route handler. Jangan fetch database langsung dari client.
5. **RLS + validasi server.** Semua tabel milik pengguna dilindungi RLS. Validasi ulang input di server dengan Zod. Service role key hanya di server. Ikuti `catatduit-supabase`.
6. **Operasi atomik.** Transaksi + saldo, transfer, portofolio, dan kontribusi goal memakai RPC/transaksi DB, bukan beberapa request client. Gunakan `idempotency_key` untuk simpan transaksi.
7. **Jangan double count.** Kekayaan bersih = saldo dompet + aset non-kas + nilai pasar portofolio.
8. **Data pasar hanya di server.** API key tidak memakai `NEXT_PUBLIC_*`; selalu cache, beri timestamp, dan fallback. Ikuti `catatduit-market-data`.
9. **AI tidak menghitung.** LLM hanya menyusun jawaban dari JSON tool. `user_id` selalu dari sesi. Ikuti `catatduit-ai`.
10. **Design token, bukan warna mentah.** Ikuti `DESIGN.md` dan `catatduit-ui`. Font minimum 12 px. Tidak ada glassmorphism, glow dekoratif, atau loop animasi.
11. **Komponen dipakai ulang.** Cek `src/components/` sebelum membuat tombol, input, kartu, tabel, dialog, atau state baru. Jangan menulis ulang komponen bersama dengan style manual.
12. **Scope discipline.** Ubah seminimal mungkin sesuai permintaan. Jangan menambah dependency atau abstraksi tanpa kebutuhan nyata.
13. **Jangan commit rahasia.** `.env.local` lokal saja. Jangan log atau ekspos `SUPABASE_SERVICE_ROLE_KEY`, `MARKET_DATA_API_KEY`, LLM API key, `CRON_SECRET`, atau kredensial lain.
14. **Kejujuran data.** Jangan mengarang angka, testimoni, atau klaim keamanan. Data demo diberi label dan `is_demo = true`. Harga mock diberi label "Harga simulasi".

## Workflow pengembangan

1. **Baca konteks:** `PRD-CatatDuit.md` bagian terkait, `DESIGN.md` untuk UI, dan skill domain yang relevan.
2. **Telusuri kode sekitar:** halaman, komponen, engine, schema, dan test yang berdekatan sebelum mengedit. Cocokkan gaya file yang ada (2 spasi, double quotes, semicolon, tipe TS eksplisit).
3. **Rencanakan alur data:** route -> query/server action/RPC -> engine -> komponen -> style. Tulis rencana singkat untuk tugas multi-langkah.
4. **Implementasi minimal:** ikuti pola yang ada; pesan error dalam Bahasa Indonesia; tangani loading, empty, error, dan offline.
5. **Verifikasi:**
   - `npx tsc --noEmit` lulus.
   - `npm run lint` lulus.
   - Unit/integration test domain lulus, terutama finance engine, RLS, portofolio, market data, AI guardrail, export.
   - Perubahan UI diperiksa di browser (360, 768, 1440); tidak ada font di bawah 12 px; tidak ada overflow horizontal.
   - Perubahan schema diuji dengan migrasi + seed yang aman.
6. **Laporkan** dalam Bahasa Indonesia: apa yang berubah, cara verifikasi, dan risiko atau sisa pekerjaan.

## Tugas umum

- **Scaffold awal:** siapkan Next.js + Tailwind + shadcn/ui, token `DESIGN.md`, layout publik/auth/app, Supabase client/server, migrasi awal, RLS, seed, dan test dasar.
- **Tambah halaman `(app)`:** buat `page.tsx` dengan `metadata`, ambil data di Server Component, pakai AppShell dan komponen bersama, tambahkan item navigasi di sidebar/topbar/mobile-nav.
- **Tambah tabel/kolom:** buat migrasi SQL, index/constraint, policy RLS, regenerate tipe, update query/action/validation/seed, dan test RLS.
- **Ubah rumus keuangan:** ubah hanya `src/lib/finance/`, perbarui test vector, dan pastikan angka di dashboard, statistik, laporan, dan AI ikut berubah.
- **Tambah provider data pasar:** implementasikan adapter di `lib/market-data/`, tambahkan mock, cache, fallback, dan test.
- **Tambah tool AI:** daftarkan tool, pastikan `user_id` dari sesi, pakai engine yang sama, tambahkan uji guardrail.
- **Tambah export:** buat builder di `lib/export/` yang memakai service data yang sama dengan UI; test angka identik.
- **Tambah komponen UI:** cek `src/components/` dan token `globals.css`; ikuti `catatduit-ui` dan `antislop-ui`.

## Definition of Done

- Fitur/perbaikan berjalan dan sesuai acceptance criteria PRD.
- Data diambil/diubah lewat lapisan data dengan validasi server dan operasi atomik.
- RLS diuji: pengguna A tidak dapat membaca/menulis data pengguna B, termasuk lampiran Storage.
- Angka konsisten di dashboard, halaman modul, statistik, laporan, dan AI.
- Transfer tidak memengaruhi pemasukan/pengeluaran.
- Design token, font minimum 12 px, mode privasi, state loading/empty/error/offline, dan aksesibilitas terjaga.
- `npx tsc --noEmit`, `npm run lint`, test relevan, dan `npm run build` lulus.
- Tidak ada rahasia ter-commit; tidak ada file tak terkait yang berubah.
