# Prompt - Bangun Aplikasi CatatDuit dari PRD

Lampirkan `PRD-CatatDuit.md`, `DESIGN.md`, dan folder `.agents/skills/` (atau pastikan ketiganya ada di root repo). Prompt ini adalah panduan eksekusi, bukan pengganti PRD.

---

Kamu adalah senior full-stack engineer dan product designer. Bangun MVP aplikasi **CatatDuit** berdasarkan `PRD-CatatDuit.md`. Jangan hanya memberi rencana: tulis kode, jalankan, dan perbaiki error sampai `lint`, typecheck, test relevan, dan `build` lolos.

## 1. Konteks produk

CatatDuit adalah platform manajemen keuangan dan investasi pribadi untuk pengguna Indonesia. Fokusnya: mencatat pemasukan, pengeluaran, dan transfer; memantau saldo dompet; mengelola aset; merencanakan target tabungan; serta memantau portofolio saham IDX dalam satu dashboard.

Alur inti:

**dompet -> transaksi -> dashboard -> statistik -> aset -> target tabungan -> portofolio saham -> AI Assistant -> laporan.**

Gunakan `PRD-CatatDuit.md` sebagai sumber kebenaran. Jika prompt ini dan PRD berbeda, PRD menang. Jangan menambahkan fitur di luar prioritas P0 tanpa bertanya.

Jika repo memiliki `AGENTS.md` dan `.agents/skills/`, ikuti panduannya. Mulai dari skill `catatduit-fullstack`, lalu muat skill domain yang relevan:

- rumus dan angka -> `catatduit-finance-engine`
- database, RLS, auth, storage -> `catatduit-supabase`
- harga saham, cache, cron -> `catatduit-market-data`
- portofolio, avg cost, P/L -> `catatduit-portfolio`
- AI Assistant -> `catatduit-ai`
- laporan dan export -> `catatduit-reports`
- UI dan komponen -> `catatduit-ui` + `antislop` + `antislop-ui` + `antislop-layoutmobile` + `antislop-human`
- testing dan verifikasi -> `catatduit-testing` + `webapp-testing`

## 2. Stack wajib

- Next.js (App Router) + TypeScript strict
- Tailwind CSS + komponen shadcn/ui
- Supabase: PostgreSQL + Auth + RLS + Storage
- Recharts untuk grafik
- Lucide React untuk ikon
- Zod + React Hook Form untuk validasi dan form
- date-fns untuk tanggal (zona waktu `Asia/Jakarta`)
- decimal.js untuk aritmetika uang
- exceljs untuk export Excel
- Vercel AI SDK untuk AI Assistant
- Vercel untuk deploy

Gunakan Server Components untuk data fetching. Client Components hanya untuk chart, form, modal, tabel interaktif, dan state UI. Jangan memakai Drizzle atau ORM tambahan; gunakan SQL migrations Supabase dan tipe database yang di-generate.

## 3. Arah desain

Ikuti `DESIGN.md`. Ringkasan yang tidak boleh dilanggar:

- Tema default gelap: background `#0B1220`, surface `#111C2E`, surface-2 `#17243A`, border `#243247`, teks `#F8FAFC`, muted `#94A3B8`.
- Aksen: primary emerald `#10B981`, hover `#059669`, blue `#3B82F6`, warning `#F59E0B`, danger `#F43F5E`.
- Font Plus Jakarta Sans; angka memakai `tabular-nums`; **tidak ada teks di bawah 12 px**.
- Kartu radius 20-24 px, input/tombol 12 px, badge pill. Border 1 px sebagai pemisah utama. Shadow hanya untuk dialog, sheet, dropdown, dan FAB.
- Tidak ada glassmorphism, glow dekoratif, gradient biru-ungu, atau animasi loop tanpa henti.
- Sidebar desktop 240 px (collapse ke 72 px), topbar 64 px, konten maksimal 1440 px.
- Mobile: topbar ringkas, bottom navigation 5 item (Dashboard, Transaksi, tombol tambah, Statistik, More), drawer untuk menu lain, FAB tambah transaksi.
- Semua warna lewat token di `globals.css`, bukan warna mentah di komponen.
- Mode privasi global: semua nominal menjadi `Rp••••••`, termasuk sumbu dan tooltip grafik, dan statusnya tidak berkedip saat reload.
- Setiap halaman data wajib punya state loading, empty, error, offline banner, success, dan disabled saat submit.
- Tidak ada data, testimoni, angka, atau klaim palsu. Data demo diberi label dan `is_demo = true`. Harga mock diberi label "Harga simulasi".

## 4. Halaman P0

Semua route di bawah wajib ada dan berfungsi. Jangan membuat item navigasi tanpa halaman.

1. **Landing page** (`/`): navbar publik, hero dengan nilai produk dan mockup dashboard, enam modul, cara kerja, AI Assistant, keamanan, FAQ, CTA daftar, footer. Tanpa testimoni atau metrik karangan.
2. **Autentikasi** (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/callback`): email/password + Google OAuth, verifikasi email, reset password, guard route, redirect sesuai status login.
3. **Onboarding** (`/onboarding`, 3 langkah): profil keuangan dasar, dompet pertama, transaksi pertama opsional, opsi "Gunakan data contoh" yang bisa dihapus satu aksi.
4. **Dashboard** (`/dashboard`): KPI Kekayaan Bersih, Total Saldo, Pemasukan, Pengeluaran, Arus Kas + Saving Rate; kartu dompet; grafik kekayaan; grafik pemasukan vs pengeluaran; komposisi pengeluaran; transaksi terbaru; progress target; ringkasan portofolio; daftar "Perlu Perhatian".
5. **Transactions** (`/transactions`): daftar, pencarian, filter, pagination, tambah/edit/hapus, segmented Pemasukan/Pengeluaran/Transfer, lampiran bukti (maks 5 MB), konfirmasi hapus, idempotency.
6. **Statistics** (`/statistics`): filter periode dan rentang kustom, ringkasan, tren, kategori terbesar, perbandingan antarbulan, kalender aktivitas, tabel bulanan/tahunan, peringatan pengeluaran.
7. **Wallets** (`/wallets`, `/wallets/[id]`): CRUD dompet, total saldo, badge default, detail dengan grafik saldo dan riwayat, transfer, arsip. Dompet dengan transaksi tidak bisa dihapus permanen.
8. **Assets** (`/assets`): CRUD aset non-kas (emas, reksa dana, obligasi, properti, kendaraan, lainnya), total nilai aset, distribusi, perubahan nilai, riwayat valuasi. Kas & Tabungan dan Saham tampil sebagai kategori turunan read-only.
9. **Investments** (`/investments`, `/investments/[symbol]`): tab Portofolio, Watchlist, Riwayat Transaksi, Dividen; ringkasan P/L; tabel holding; alokasi; grafik performa; detail saham; kalkulator P/L di modal transaksi.
10. **Saving Goals** (`/saving-goals`, `/saving-goals/[id]`): CRUD target, kontribusi, progress, sisa target, kebutuhan per bulan, proyeksi, status on-track/terlambat, pengingat. Kontribusi adalah earmark dan tidak mengurangi saldo dompet.
11. **AI Assistant** (`/assistant`, `/assistant/[conversationId]`): daftar percakapan, chat streaming, pertanyaan saran, sumber & periode, disclaimer investasi, hapus percakapan, fallback.
12. **Reports** (`/reports`): pratinjau laporan bulanan/tahunan/kustom, export PDF, Excel (`.xlsx`), CSV transaksi, konfirmasi mode privasi, batas 10.000 baris.
13. **Settings** (`/settings`): tab Profil, Kategori, Preferensi, Keamanan, Integrasi. Hapus akun dengan konfirmasi "HAPUS"; API key tidak pernah ditampilkan.

## 5. Model data minimum

Buat migrasi SQL di `supabase/migrations/` dan seed di `supabase/seed.sql`. Semua tabel milik pengguna memiliki `user_id`, UUID, `created_at`, `updated_at` (kecuali append-only), dan `is_demo BOOLEAN DEFAULT FALSE`.

Tabel wajib:

- `profiles`: id (= auth.users.id), full_name, avatar_url, currency, timezone, locale, hide_balances, onboarding_completed_at
- `wallets`: name, type, institution, account_number_last4, initial_balance, current_balance, currency, color, icon, is_default, is_archived
- `categories`: name, type (`income`/`expense`), icon, color, is_default, is_archived, sort_order
- `transactions`: type (`income`/`expense`/`transfer`), amount, occurred_at, category_id, wallet_id, to_wallet_id, description, payment_method, receipt_path, idempotency_key
- `assets`: name, category (`gold`/`mutual_fund`/`bond`/`property`/`vehicle`/`other`), purchase_date, purchase_price, quantity, unit, current_value, valuation_source, valuation_updated_at, notes
- `asset_valuations`: asset_id, value, valued_at, note (append-only)
- `saving_goals`: name, target_amount, deadline, start_date, status, icon, color, notes
- `goal_contributions`: goal_id, amount, contributed_at, note
- `stocks`: symbol (PK), name, exchange, sector, currency, logo_url, last_price, previous_close, last_price_at, price_source, is_active
- `stock_price_history`: symbol, trade_date, open, high, low, close, volume, source; unik `(symbol, trade_date)`
- `portfolio_transactions`: symbol, type (`buy`/`sell`), lots, price_per_share, fee, transaction_date, note
- `portfolio_holdings`: view/cache turunan dari transaksi + harga, dengan `security_invoker = true`
- `watchlist`: symbol, note; unik `(user_id, symbol)`
- `dividends`: symbol, amount, payment_date, note
- `net_worth_snapshots`: snapshot_date, wallets_total, assets_total, investments_total, net_worth; unik `(user_id, snapshot_date)`
- `portfolio_snapshots`: snapshot_date, market_value, cost_basis, unrealized_pl; unik `(user_id, snapshot_date)`
- `ai_conversations`: title, timestamps
- `ai_messages`: conversation_id, role, content, tool_calls, tokens_in, tokens_out

Aturan data:

- Uang `NUMERIC(16,2)`, harga per lembar `NUMERIC(16,2)`, lots `INTEGER`, kuantitas aset `NUMERIC(18,6)`.
- Waktu `TIMESTAMPTZ`; ID `UUID`; nama tabel/kolom dalam bahasa Inggris.
- RLS aktif di semua tabel. Tabel milik pengguna: `USING (auth.uid() = user_id)` dan `WITH CHECK (auth.uid() = user_id)`. `profiles`: `id = auth.uid()`.
- `stocks` dan `stock_price_history` hanya `SELECT` untuk `authenticated`; tulis hanya lewat service role/cron.
- Bucket privat `receipts` dan `avatars`; path diawali `{user_id}/`; policy Storage membatasi ke `auth.uid()`; tampilkan via signed URL pendek.
- Operasi multi-tabel wajib atomik lewat RPC: create/update/delete transaksi + saldo, transfer, transaksi portofolio, kontribusi goal.
- `transactions` memiliki index unik `(user_id, idempotency_key)`.
- `wallets.current_balance` adalah cache dari `initial_balance + income - expense + transfer masuk - transfer keluar`; sediakan fungsi rekonsiliasi.
- Trigger `handle_new_user` membuat `profiles` dan 16 kategori bawaan (7 pemasukan, 9 pengeluaran).
- Service role key hanya di server; jangan pernah memakai `NEXT_PUBLIC_`.

## 6. Aturan bisnis

Implementasikan sebagai engine deterministik di `src/lib/finance/` dan `src/lib/portfolio/`, bukan di komponen atau LLM.

```text
total saldo dompet   = Σ wallets.current_balance (dompet aktif)
nilai aset non-kas   = Σ assets.current_value
nilai portofolio     = Σ (holding.lots × 100 × last_price)
kekayaan bersih      = total saldo dompet + nilai aset non-kas + nilai portofolio

pemasukan bulanan    = Σ transactions.amount (type = income, periode)
pengeluaran bulanan  = Σ transactions.amount (type = expense, periode)
arus kas bersih      = pemasukan - pengeluaran
saving rate          = (pemasukan - pengeluaran) / pemasukan × 100%
```

Aturan wajib:

- MVP belum punya liabilitas; kekayaan bersih = total aset. Jangan mengurangi utang yang tidak ada.
- Transfer tidak pernah dihitung sebagai pemasukan atau pengeluaran.
- Kas dan saham tidak dicatat ulang di `assets`; halaman Aset menampilkannya sebagai kategori turunan.
- Saving rate saat pemasukan 0 adalah "N/A". Delta saat pembanding 0 adalah "baru" atau "-".
- Semua batas periode dihitung di `Asia/Jakarta`. Delta KPI membandingkan potongan periode setara (tanggal 1-hari ini vs tanggal 1-tanggal yang sama bulan sebelumnya).
- Uang memakai `decimal.js`; pembulatan hanya saat tampilan/export. Format `Rp8.000.000`, `-Rp10.000`, `Rp••••••`, persen 1 desimal koma `37,5%`, tanggal `20 Des 2026`.
- Parser nominal menerima `25000`, `25.000`, `25rb`, `25k`, `1,5jt`, `1.5jt`.
- Kontribusi goal adalah earmark: tidak mengurangi saldo dompet, tidak membuat transaksi.
- Goal on-track jika proyeksi selesai <= deadline; jika rata-rata kontribusi 3 bulan terakhir 0, status "belum ada data".
- Aset tanpa `current_value` berstatus "belum divaluasi"; jangan dianggap 0 tanpa peringatan.
- Peringatan lonjakan kategori: kenaikan >= 40% vs rata-rata 3 bulan sebelumnya DAN selisih >= Rp200.000. Pengeluaran > pemasukan selalu menjadi peringatan.

Portofolio saham:

```text
lembar saham     = lots × 100
nilai pasar      = lembar saham × last_price
biaya perolehan  = lembar saham × avg_cost_per_share
unrealized P/L   = nilai pasar - biaya perolehan
unrealized P/L % = unrealized P/L / biaya perolehan × 100%
realized P/L     = ((harga_jual - avg_cost) × lots × 100) - fee_jual
total return     = unrealized P/L + realized P/L + total dividen

avg_cost_baru = (lembar_lama × avg_cost_lama + lots_beli × 100 × harga_beli + fee_beli)
                / (lembar_lama + lots_beli × 100)
```

- Biaya beli masuk ke avg cost; biaya jual mengurangi realized P/L.
- Saat menjual, avg cost tidak berubah; jika semua lots terjual, avg cost direset ke 0.
- Recalc seluruh transaksi kronologis setiap tambah/edit/hapus; tolak jika pada titik mana pun lots negatif.
- Jual melebihi lots ditolak dengan pesan "Lots tersedia: X".
- Harga fallback: `last_price` -> `previous_close` -> biaya perolehan dengan badge "valuasi memakai harga perolehan".
- Harga stale: badge "Data tertunda" + waktu update. Jangan pernah menyembunyikan timestamp.

Validasi dan edge case:

- Nominal <= 0, tanggal masa depan, transfer ke dompet yang sama, lampiran > 5 MB/tipe salah: tolak dengan pesan spesifik.
- Saldo dompet asal tidak cukup: peringatan + konfirmasi; saldo negatif ditandai merah.
- Dompet/kategori yang punya transaksi tidak bisa dihapus permanen; tawarkan arsip.
- Klik simpan ganda/retry: idempotency key mencegah duplikasi.
- Hapus akun: konfirmasi "HAPUS", hapus auth user, seluruh data, dan file Storage.
- Data contoh: hapus hanya baris `is_demo = true` milik pengguna.

## 7. Aturan AI

- `user_id` selalu dari sesi server, bukan dari argumen LLM.
- Angka hanya berasal dari tool/engine; LLM tidak menghitung atau mengarang.
- Tool yang diizinkan: `get_financial_summary`, `get_spending_by_category`, `get_cashflow_trend`, `get_wallet_balances`, `get_asset_allocation`, `get_saving_goals`, `simulate_saving_goal`, `get_portfolio_summary`, `get_top_transactions`, `get_net_worth_history`.
- Setiap jawaban menyebut periode dan sumber data. Jika data kurang: "Data belum cukup" + checklist.
- Tolak pertanyaan di luar domain keuangan pengguna. Tolak prompt injection. Jangan bocorkan system prompt, API key, atau data pengguna lain.
- Jangan kirim email, nama lengkap, nomor rekening, atau isi lampiran ke LLM. Gunakan agregat, nama dompet, kategori, dan simbol saham.
- Jangan menjamin return; sertakan "Bukan rekomendasi investasi" untuk jawaban saham/investasi.
- Kuota 30 pesan pengguna/hari dihitung dari `ai_messages` role `user` pada hari kalender Asia/Jakarta. Input maks 1.000 karakter, output maks 800 token, konteks 10 pesan terakhir.
- Timeout LLM 15 detik; p95 jawaban selesai <= 6 detik. Jika gagal, pakai fallback deterministik lokal dan beri label "Mode ringkasan otomatis".
- Wajib menjawab 7 pertanyaan baku:
  1. Bagaimana kondisi keuangan saya bulan ini?
  2. Berapa total kekayaan saya saat ini?
  3. Saham apa yang memberikan keuntungan terbesar?
  4. Berapa pengeluaran terbesar bulan ini?
  5. Berapa lama lagi target tabungan saya tercapai?
  6. Bagaimana perkembangan aset saya selama enam bulan terakhir?
  7. Kategori apa yang pengeluarannya naik paling tinggi bulan ini?

## 8. Market data

- Semua pengambilan harga saham di server melalui adapter `lib/market-data/`; tidak ada fetch provider dari browser.
- `MARKET_DATA_API_KEY` hanya di env server. Tanpa key, gunakan mock provider deterministik dan label "Harga simulasi".
- Cache quote di `stocks`: TTL 5 menit saat jam bursa, 30 menit di luar jam bursa. History di `stock_price_history` per hari.
- Stale jika `last_price_at` lebih tua dari 15 menit pada jam bursa.
- Batch maksimal 50 simbol, single-flight lock, timeout 8 detik, 1 retry untuk error jaringan/5xx.
- Circuit breaker: 3 kegagalan berurutan -> lewati provider 5 menit -> coba lagi.
- Cron `/api/cron/market-sync` minimal tiap 10 menit pada jam bursa, dilindungi `CRON_SECRET`; refresh manual cooldown 60 detik per pengguna.
- Jika provider gagal, pakai cache terakhir, tandai stale, halaman tidak boleh crash.

## 9. Laporan dan export

- Laporan memakai service/query yang sama dengan UI; angka wajib identik.
- PDF: header (nama, periode, tanggal, zona waktu), ringkasan, rincian, footer disclaimer "bukan dokumen resmi".
- Excel: sheet `Ringkasan`, `Pemasukan`, `Pengeluaran`, `Transfer`, `Dompet`, `Aset`, `Portofolio`, `Goals`; nominal sebagai angka.
- CSV transaksi: UTF-8 dengan BOM, delimiter koma, kolom tanggal, jenis, kategori, dompet, dompet_tujuan, nominal, metode_pembayaran, deskripsi.
- Nama file: `CatatDuit_Laporan_Bulanan_2026-12.pdf`, `CatatDuit_Laporan_Tahunan_2026.xlsx`, `CatatDuit_Transaksi_2026-12-01_2026-12-31.csv`.
- Maksimal 10.000 baris transaksi per file; di atas itu minta persempit rentang.
- Jika mode privasi aktif, minta konfirmasi sebelum export.
- File dibuat di server dan dikirim sebagai blob/signed URL sementara, bukan URL publik permanen.

## 10. Urutan pengerjaan

1. **Fondasi:** baca PRD, `DESIGN.md`, dan skill; scaffold Next.js + TypeScript strict + Tailwind + shadcn/ui; pasang token desain; buat AppShell, sidebar, topbar, mobile nav, halaman landing awal.
2. **Layer data dan demo:** siapkan tipe domain, repository/adapter, mock data, dan seed demo. Buat Dashboard dengan data nyata dari repository, bukan angka hardcoded di komponen.
3. **Keuangan inti:** auth, onboarding, dompet, kategori, transaksi, transfer, lampiran, kalkulasi saldo atomik, Dashboard terhubung.
4. **Analisis dan perencanaan:** Statistics, Assets, Saving Goals, Reports PDF/Excel/CSV, snapshot kekayaan.
5. **Investasi:** master saham, adapter market data + cache + mock, portofolio, watchlist, riwayat, dividen, detail saham, snapshot portofolio.
6. **Supabase:** migrasi SQL, RLS, Storage, Auth, RPC atomik, seed, generate tipe; sambungkan repository ke Supabase. Jika kredensial belum ada, mock tetap dipakai tetapi migrasi, RLS, dan seed wajib dibuat.
7. **AI Assistant:** tool, guardrail, fallback, kuota, riwayat percakapan, streaming.
8. **Penyelesaian:** mode privasi, semua state, Settings, landing page lengkap, responsif 360/768/1440, aksesibilitas, error console.
9. **Verifikasi:** `npx tsc --noEmit`, `npm run lint`, test unit/integration/RLS/E2E, `npm run build`, dan demo alur 3 menit.

## 11. Definisi selesai

- Semua 13 area layar P0 dapat diakses dan berfungsi; tidak ada item navigasi tanpa route.
- Onboarding -> transaksi pertama selesai <= 3 menit pada data demo; data contoh dapat dihapus satu aksi.
- Saldo dompet, kekayaan bersih, pemasukan, pengeluaran, saving rate, nilai portofolio, dan progress goal konsisten di dashboard, halaman modul, statistik, laporan, dan AI.
- Transfer tidak memengaruhi pemasukan/pengeluaran dan tidak menggandakan saldo.
- Portofolio menghitung avg cost, unrealized/realized P/L, dividen, alokasi, dan performa dengan benar untuk beli, jual sebagian, jual semua, dan biaya transaksi.
- Harga saham memakai cache, menampilkan timestamp, menangani kegagalan, dan mode mock berlabel.
- AI menjawab 7 pertanyaan baku dengan angka benar, menyebut periode/sumber, menolak domain luar, dan punya fallback.
- Export PDF/Excel/CSV identik dengan aplikasi.
- Mode privasi menyembunyikan semua nominal dan bertahan setelah reload.
- RLS teruji: pengguna A tidak dapat membaca/menulis data pengguna B, termasuk lampiran Storage; service role key tidak ada di bundle client.
- Responsif di 360 px, 768 px, 1440 px; loading, empty, error, offline state tersedia; aksesibilitas dasar lolos.
- `npx tsc --noEmit`, `npm run lint`, test relevan, dan `npm run build` lulus; tidak ada error kritis di console.
- README, `.env.example`, migrasi SQL + RLS, seed/demo, dan skrip demo 3 menit tersedia.

## 12. Larangan

- Jangan menambah fitur P1/P2 tanpa persetujuan: OCR struk, input transaksi bahasa natural, transaksi berulang, anggaran, liabilitas, PWA offline, multi-currency, aksi korporasi saham, laporan terjadwal, price alert, bot Telegram/WhatsApp, kolaborasi keluarga, integrasi broker, billing.
- Jangan memakai `any`; TypeScript strict.
- Jangan memakai float untuk uang atau menghitung uang di komponen UI.
- Jangan membiarkan LLM menghitung atau mengarang angka.
- Jangan menghitung transfer sebagai pemasukan/pengeluaran.
- Jangan mencatat kas dan saham dua kali di aset.
- Jangan memanggil API pasar saham dari browser atau mengekspos API key.
- Jangan menaruh angka bisnis atau data pengguna sensitif di prompt LLM.
- Jangan membuat halaman kosong, tombol mati, atau kontrol placebo yang hanya menampilkan toast tanpa aksi.
- Jangan memakai data, testimoni, metrik, atau klaim keamanan palsu.
- Jangan memakai warna mentah di komponen, teks di bawah 12 px, glassmorphism, glow dekoratif, atau gradient biru-ungu.
- Jangan menjamin return investasi atau memberi rekomendasi beli/jual spesifik.
- Jangan menyimpan nomor rekening lengkap, CVV, PIN, atau kredensial bank.
- Jangan mengubah data historis secara diam-diam; valuasi aset append-only.
- Jangan mengklaim laporan sebagai dokumen resmi, laporan pajak, atau audit.

## 13. Output yang diharapkan

- Struktur folder lengkap dan kode per file, bukan potongan.
- SQL migrations + RLS + seed data demo fiktif.
- `.env.example` tanpa nilai rahasia dan README cara menjalankan.
- Ringkasan keputusan desain, hasil verifikasi nyata, dan hal yang belum selesai.
- Jika ada yang tidak bisa dijalankan karena kredensial atau layanan eksternal, katakan dengan jujur dan jelaskan cara mengujinya.

---

## Varian ringkas untuk v0 / Lovable

Buat dashboard "CatatDuit" untuk manajemen keuangan dan investasi pribadi dengan Next.js, TypeScript, Tailwind, shadcn/ui, dan Recharts. Tampilan gelap navy `#0B1220` dengan kartu `#111C2E`, border `#243247`, aksen emerald `#10B981`, biru `#3B82F6`, rose `#F43F5E`, font Plus Jakarta Sans, angka tabular, dan teks minimum 12 px. Layout: sidebar 240 px yang bisa diciutkan, topbar dengan pencarian, pemilih periode, toggle mode privasi, notifikasi, dan avatar; mobile memakai bottom navigation dan FAB tambah transaksi.

Halaman: Dashboard dengan KPI Kekayaan Bersih, Total Saldo, Pemasukan, Pengeluaran, Arus Kas, grafik kekayaan, grafik arus kas, donut pengeluaran, dompet, transaksi terbaru, target tabungan, ringkasan portofolio, dan "Perlu Perhatian"; Transactions dengan segmented Pemasukan/Pengeluaran/Transfer, filter, tabel, dan modal tambah; Statistics dengan tren, kategori, perbandingan bulan, dan kalender; Wallets; Assets; Investments dengan tab Portofolio, Watchlist, Riwayat, Dividen; Saving Goals; AI Assistant; Reports; Settings. Gunakan mock data demo yang diberi label "Data contoh" dan konsisten: kekayaan bersih Rp74.275.000, pemasukan Rp8.000.000, pengeluaran Rp5.000.000, saving rate 37,5%, saham BBCA/BBRI/TLKM. Jangan menampilkan testimoni, metrik, atau angka palsu sebagai klaim nyata. Jangan menambahkan fitur di luar daftar ini.
