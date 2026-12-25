# PantauDuit - Agent Guide

**Produk:** PantauDuit - platform manajemen keuangan dan investasi pribadi.
**Sumber requirement:** `PRD-PantauDuit.md` (sumber kebenaran).
**Prompt implementasi:** `PROMPT-PantauDuit.md`.
**Arah desain:** `DESIGN.md`.
**Stack:** Next.js (App Router) + TypeScript strict + Tailwind CSS + shadcn/ui + Supabase (PostgreSQL + Auth + RLS + Storage) + Recharts + Zod + React Hook Form + date-fns + decimal.js + exceljs + Vercel AI SDK + Lucide React + Vercel.
**Status repo:** PRD, prompt implementasi, arah desain, skills, kode aplikasi Next.js (`src/`), migrasi Supabase (`supabase/`), dan unit test (`tests/`) sudah tersedia. Aplikasi berjalan dalam mode lokal (localStorage) sampai kredensial Supabase diisi. Verifikasi: `npm run lint`, `npm run lint:type`, `npx tsc --noEmit`, `npm test`, `npm run build`.

## Project agent skills

Skills tersedia di `.agents/skills/`:

**Domain proyek**

- `catatduit-fullstack` - panduan utama proyek: arsitektur, route, alur data, aturan kerja, workflow, definition of done.
- `catatduit-finance-engine` - rumus deterministik: saldo dompet, kekayaan bersih, saving rate, aset, target tabungan, ambang peringatan, format angka.
- `catatduit-supabase` - skema PostgreSQL, RLS, Storage, Auth, RPC atomik, idempotency, dan keamanan data keuangan.
- `catatduit-market-data` - adapter API saham, cache, TTL, cron, circuit breaker, fallback, dan mode mock.
- `catatduit-portfolio` - portofolio saham: lots, average cost, unrealized/realized P/L, watchlist, dividen, snapshot.
- `catatduit-ai` - AI Financial Assistant: tool calling, guardrail, fallback, evaluasi 7 pertanyaan baku, privasi.
- `catatduit-reports` - laporan PDF, Excel, CSV: isi, format, nama file, batas, konsistensi angka.
- `catatduit-ui` - design system dan pola UI: token, tipografi, layout, navigasi, mode privasi, state, aksesibilitas.
- `catatduit-responsive` - fitur responsif lintas layar: breakpoint, AppShell, navigasi mobile/tablet/desktop, grid, tabel, chart, dialog/sheet, form, overflow, touch target, dan verifikasi 360/768/1440 px.
- `catatduit-typography` - sistem tipografi: Plus Jakarta Sans, skala minimum 12 px, hierarki heading/nominal/label, angka tabular, dan audit `npm run lint:type`.
- `catatduit-testing` - strategi pengujian unit, integrasi, RLS, E2E, AI, market data, dan checklist verifikasi.
- `catatduit-prod-audit` - audit menyeluruh sebelum produksi: security, performance, keandalan operasional, kelengkapan produk, format temuan P0-P3, dan gerbang GO/NO-GO.

**Kualitas UI, kode, layout, copy, dan aksesibilitas**

- `antislop`, `antislop-ui`, `antislop-code`, `antislop-copywriting`, `antislop-human`, `antislop-layoutmobile` - aturan kualitas agar UI, copy, komentar, layout mobile, dan aksesibilitas tidak terasa AI slop.
- `ryux`, `ui-moments-reference` - design intelligence (Analyze, Design, Build, Critique, QA) dan referensi pola interaksi.
- `karpathy-guidelines`, `find-skills`, `in-your-own-words` - disiplin pengerjaan, pencarian skill, dan restatement tujuan.
- `webapp-testing`, `web-artifacts-builder` - testing aplikasi lokal dengan Playwright dan prototipe artifact mandiri.
- `founder-*` - perspektif produk, brand, pricing, marketing, launch, dan operasional. Opsional, bukan panduan coding harian.

## Cara pakai

1. Selalu mulai dengan `catatduit-fullstack` untuk tugas apa pun di repo ini.
2. Baca `PRD-PantauDuit.md` bagian yang relevan dan `DESIGN.md` untuk pekerjaan UI. Jika PRD ambigu, catat asumsi dan tanyakan sebelum mengarang aturan bisnis.
3. Muat skill domain sesuai tugas:
   - rumus, saldo, laporan angka, target, aset -> `catatduit-finance-engine`
   - tabel, migrasi, RLS, Storage, auth, server action -> `catatduit-supabase`
   - harga saham, cache, cron, penyedia API -> `catatduit-market-data`
   - portofolio, avg cost, P/L, watchlist, dividen -> `catatduit-portfolio`
   - AI Assistant, tool, guardrail, prompt -> `catatduit-ai`
   - PDF, Excel, CSV -> `catatduit-reports`
   - halaman, komponen, landing, styling -> `catatduit-ui` + `antislop` + `antislop-ui` + `antislop-layoutmobile` + `antislop-human` (opsional `ryux`)
   - responsive mobile/tablet/desktop, breakpoint, navigasi mobile, overflow -> `catatduit-responsive` + `antislop-layoutmobile`
   - tipografi, ukuran font, heading, label, angka -> `catatduit-typography` + agent `.opencode/agents/typography.md`
   - copy, pesan error, landing -> `antislop-copywriting`
   - verifikasi, test, E2E -> `catatduit-testing` + `webapp-testing`
4. Jangan menambah fitur di luar prioritas P0 tanpa persetujuan. P1/P2 ada di PRD dan masuk backlog.
5. Jangan memakai data keuangan nyata di demo, test, atau screenshot. Data contoh wajib berlabel dan memakai `is_demo = true`.
6. Jangan pernah commit atau log rahasia: `SUPABASE_SERVICE_ROLE_KEY`, `MARKET_DATA_API_KEY`, LLM API key, `CRON_SECRET`, atau kredensial lain.
7. Verifikasi dengan `npm run lint`, `npx tsc --noEmit`, test relevan, dan `npm run build` sebelum menyatakan selesai. Untuk perubahan UI, jalankan aplikasi dan periksa 360 px, 768 px, dan 1440 px.
8. Sebelum rilis produksi, muat `catatduit-prod-audit` dan jalankan audit lengkap (security, performance, operasional, kelengkapan produk).

## Prinsip yang tidak boleh dilanggar

- Angka keuangan dihitung deterministik di server, bukan oleh LLM.
- Uang memakai `NUMERIC` dan `decimal.js`, bukan float.
- Transfer tidak dihitung sebagai pemasukan atau pengeluaran.
- Kas dan saham tidak dicatat ulang sebagai aset; halaman Aset menampilkannya sebagai kategori turunan.
- Harga saham hanya diambil di server, memakai cache, dan selalu menampilkan waktu update.
- AI hanya membacakan angka dari tool dan tidak menjamin return.
- Semua tabel milik pengguna dilindungi RLS; pengguna hanya dapat mengakses datanya sendiri.
- UI memakai token di `DESIGN.md`, bukan warna mentah, dan tidak memakai teks di bawah 12 px.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
