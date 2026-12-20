# PRD — CatatDuit

**Produk:** CatatDuit — platform manajemen keuangan dan investasi pribadi
**Versi:** 1.0 (MVP)
**Tanggal:** 20 Desember 2026
**Status:** Draft untuk implementasi
**Referensi konsep:** Konsep Platform Manajemen Keuangan dan Investasi Pribadi; referensi produk `catatduit.id`
**Stack acuan:** Next.js (App Router) + TypeScript strict + Tailwind CSS + shadcn/ui · Supabase (PostgreSQL + Auth + RLS + Storage) · Recharts · Zod + React Hook Form · date-fns · Vercel AI SDK · decimal.js · exceljs · Lucide React · Vercel

---

## 1. Ringkasan Produk

CatatDuit membantu pengguna mencatat pemasukan, pengeluaran, dan transfer; memantau saldo dompet; mengelola aset; merencanakan target tabungan; serta memantau portofolio saham Indonesia — semuanya dalam satu dashboard.

Berbeda dari aplikasi pencatat pengeluaran yang berhenti di daftar transaksi, CatatDuit menyatukan **arus kas harian**, **kekayaan bersih**, dan **portofolio investasi** dalam satu model data. Setiap transaksi atau perubahan nilai aset langsung memengaruhi ringkasan keuangan, analisis, laporan, dan jawaban AI Assistant.

**One-liner:** *Catat pengeluaran, pantau kekayaan, kelola investasi — satu akun untuk seluruh kondisi keuangan.*

### 1.1 Masalah utama

| Masalah | Akibat |
|---|---|
| Uang tersebar di banyak rekening, e-wallet, tunai, dan RDN | Sulit tahu total saldo dan kekayaan bersih yang sebenarnya |
| Pencatatan manual di spreadsheet atau catatan terpisah | Data cepat basi, rumus rusak, dan malas dilanjutkan |
| Pemasukan dan pengeluaran tercampur dengan transfer | Laporan bulanan salah; transfer dianggap pengeluaran |
| Aset dan investasi dicatat di tempat berbeda | Tidak ada gambaran alokasi aset dan performa portofolio |
| Target tabungan hanya ada di kepala | Tidak tahu berapa yang harus disisihkan tiap bulan |
| Data keuangan banyak, tetapi tidak pernah dianalisis | Pengguna tahu uangnya habis, tetapi tidak tahu ke mana |

### 1.2 Solusi

1. **Satu dashboard keuangan** — saldo dompet, pemasukan, pengeluaran, kekayaan bersih, aset, tabungan, dan saham dalam satu ringkasan.
2. **Pencatatan cepat** — pemasukan, pengeluaran, dan transfer dengan kategori, dompet, catatan, metode pembayaran, dan bukti transaksi.
3. **Dompet sebagai sumber kebenaran kas** — saldo dompet diperbarui otomatis dan atomik; transfer tidak dihitung sebagai pemasukan atau pengeluaran.
4. **Analisis yang bisa ditindaklanjuti** — tren bulanan, kategori terbesar, *saving rate*, kalender aktivitas, dan peringatan pengeluaran tidak wajar.
5. **Kekayaan menyeluruh** — dompet, aset non-kas, dan portofolio saham dihitung tanpa duplikasi.
6. **Investasi saham terpantau** — kepemilikan dicatat manual, harga pasar diambil melalui API dengan cache dan penanganan kegagalan.
7. **AI Financial Assistant** — menjawab pertanyaan berdasarkan data pengguna melalui *tool calling* deterministik, bukan karangan model.

### 1.3 Posisi & pembeda

- **Finance-first, investment-aware** — bukan sekadar pencatat pengeluaran dan bukan sekadar aplikasi portofolio saham.
- **Angka dari rule engine** — seluruh nominal, rasio, dan P/L dihitung deterministik; LLM hanya menyusun penjelasan.
- **Satu data, banyak tampilan** — dashboard, statistik, laporan, dan AI membaca sumber data yang sama.
- **Ramah pengguna Indonesia** — Rupiah, format tanggal Indonesia, zona waktu Asia/Jakarta, saham IDX dalam lot.
- **Privasi sebagai fitur** — mode sembunyikan nominal sekali klik; data dilindungi RLS per pengguna.
- **Jujur soal data pasar** — harga saham menampilkan waktu pembaruan dan label *delayed*/*stale* bila relevan.

### 1.4 Target pengguna

**Persona utama — Pekerja muda dengan banyak dompet digital**
- Usia 22–35, melek smartphone, memiliki 2–5 rekening/e-wallet.
- Penghasilan bulanan Rp5–20 juta; mulai berinvestasi saham atau reksa dana.
- Ingin tahu ke mana uang pergi, berapa yang bisa ditabung, dan bagaimana performa investasinya.
- Tidak berlatar akuntansi; menyukai tampilan modern dan input cepat.

**Persona sekunder — Investor ritel pemula**
- Memiliki 3–10 saham IDX, mencatat pembelian manual dari aplikasi sekuritas.
- Ingin melihat *unrealized P/L*, alokasi, dividen, dan performa portofolio tanpa spreadsheet.
- Kebutuhan: ringkasan portofolio yang akurat dan mudah dipahami.

**Persona tersier — Pencatat keuangan keluarga**
- Mengelola keuangan rumah tangga dan target tabungan bersama.
- Kebutuhan: kategori pengeluaran jelas, laporan bulanan, dan target tabungan yang terukur.

---

## 2. Tujuan & Non-Tujuan

### 2.1 Tujuan MVP

| ID | Tujuan | Ukuran keberhasilan |
|---|---|---|
| G1 | Pengguna baru dapat mencatat transaksi pertama dalam ≤ 3 menit | p50 ≤ 2 menit, p90 ≤ 4 menit |
| G2 | Satu alur utuh: dompet → transaksi → dashboard → statistik → laporan | Demo 3 menit selesai tanpa error |
| G3 | Kekayaan bersih konsisten di seluruh layar | Selisih Rp0 antara dashboard, aset, portofolio, laporan, dan AI |
| G4 | Portofolio saham menghitung P/L dengan benar | 100% kasus uji beli/jual/dividen/biaya sesuai formula |
| G5 | AI menjawab pertanyaan keuangan dengan angka dan periode yang benar | ≥ 90% jawaban menyebut periode & sumber data; akurasi angka 100% |
| G6 | MVP layak demo dan diluncurkan terbatas | Semua layar P0 berfungsi; `lint`, typecheck, dan build lolos |

### 2.2 Non-tujuan MVP

- Bukan aplikasi akuntansi formal dengan jurnal umum, neraca lengkap, atau fitur pajak.
- Bukan aplikasi pembayaran, transfer bank, atau dompet digital; tidak memindahkan uang sungguhan.
- Bukan sistem perdagangan saham; tidak terhubung ke rekening sekuritas dan tidak melakukan order jual/beli.
- Bukan aplikasi pinjaman, kredit skor, atau perencana pajak.
- Bukan aplikasi kolaborasi keluarga/multi-pengguna dalam satu workspace (ditunda ke P2).
- Bukan aplikasi OCR struk atau input suara di MVP (P1).
- Bukan penasihat investasi berlisensi; AI tidak memberikan jaminan return atau rekomendasi beli/jual spesifik.
- Bukan produk berlangganan di MVP; billing dan pricing ditunda ke P2.

### 2.3 Asumsi & keputusan lingkup

- **Mata uang:** IDR saja di MVP. Nilai tukar dan multi-currency masuk P1.
- **Pasar saham:** IDX terlebih dahulu; 1 lot = 100 lembar. Saham pasar lain masuk P2.
- **Utang/piutang:** belum ada di MVP. Karena itu **Kekayaan Bersih = total aset**. Jika modul liabilitas ditambahkan (P1), formula berubah menjadi `aset − liabilitas`.
- **Kas dan saham tidak dicatat ulang sebagai aset:** kas berasal dari dompet; saham berasal dari portofolio. Halaman Aset menampilkan keduanya sebagai kategori turunan (*derived*) agar tidak terjadi duplikasi.
- **Harga saham** dapat *real-time* atau *delayed* tergantung penyedia API. Aplikasi wajib menampilkan sumber dan waktu pembaruan.
- **Nama produk:** “CatatDuit” dipakai sebagai nama kerja. Nama final dan domain dikonfirmasi sebelum rilis publik.

---

## 3. Ruang Lingkup

### 3.1 Prioritas fitur

| Prioritas | Arti | Fitur |
|---|---|---|
| **P0** | Wajib untuk demo & MVP | Landing page, auth, onboarding, dashboard, dompet, kategori, transaksi + transfer + bukti, statistik, aset, target tabungan, portofolio saham, integrasi & cache harga saham, AI Assistant, laporan PDF/Excel/CSV, pengaturan & mode privasi |
| **P1** | Setelah MVP stabil | OCR struk, input transaksi bahasa natural, transaksi berulang, anggaran per kategori, liabilitas, auto-valuasi emas, PWA offline, multi-currency, aksi korporasi saham, laporan terjadwal, price alert, impor portofolio |
| **P2** | Jangka panjang | Bot Telegram/WhatsApp, kolaborasi keluarga, integrasi broker/open finance, rekomendasi investasi lanjutan, billing & langganan, saham pasar global |

### 3.2 Layar P0 (13 area)

1. **Landing page publik** — nilai produk, modul, AI, keamanan, FAQ, CTA daftar.
2. **Autentikasi** — login, registrasi, lupa password, reset password.
3. **Onboarding** — profil keuangan dasar, dompet pertama, data contoh (opsional).
4. **Dashboard** — ringkasan kekayaan, arus kas bulan ini, grafik, transaksi terbaru, progress goal, portofolio.
5. **Transactions** — daftar, filter, pencarian, tambah/edit/hapus, transfer, bukti transaksi.
6. **Statistics** — analisis keuangan, tren, kategori, kalender, perbandingan periode.
7. **Wallets** — daftar dompet, saldo, detail dompet, transfer, arsip.
8. **Assets** — aset non-kas, distribusi, perubahan nilai, kategori turunan kas & saham.
9. **Investments** — portofolio, watchlist, riwayat transaksi saham, dividen, detail saham.
10. **Saving Goals** — target, progress, kontribusi, proyeksi, pengingat.
11. **AI Assistant** — chat, riwayat percakapan, pertanyaan saran, fallback.
12. **Reports** — pratinjau laporan, export PDF, Excel, CSV.
13. **Settings** — profil, kategori, preferensi, keamanan, integrasi.

### 3.3 Peta navigasi

| # | Menu | Route | Isi utama |
|---|---|---|---|
| 1 | Dashboard | `/dashboard` | KPI, grafik kekayaan, arus kas, transaksi terbaru, goal, portofolio |
| 2 | Transactions | `/transactions` | Daftar transaksi, filter, tambah cepat, transfer |
| 3 | Statistics | `/statistics` | Tren, kategori, saving rate, kalender, perbandingan bulan |
| 4 | Wallets | `/wallets` | Dompet, saldo, detail, riwayat, transfer |
| 5 | Assets | `/assets` | Aset non-kas, distribusi, kategori turunan |
| 6 | Investments | `/investments` | Tab portofolio, watchlist, transaksi, dividen; detail saham |
| 7 | Saving Goals | `/saving-goals` | Target, progress, kontribusi, proyeksi |
| 8 | AI Assistant | `/assistant` | Chat, percakapan, pertanyaan saran |
| 9 | Reports | `/reports` | Pratinjau & export laporan |
| 10 | Settings | `/settings` | Profil, kategori, preferensi, keamanan, integrasi |

Di mobile, lima item utama tampil di bottom navigation: **Dashboard, Transactions, tombol tambah (+), Statistics, More**; item lain diakses dari drawer “More”.

---

## 4. User Journey

### 4.1 Setup pertama (target ≤ 3 menit)

1. **Landing → Daftar** — pengguna menekan “Mulai Gratis”, mengisi email/password atau memilih Google.
2. **Onboarding langkah 1 — Profil** — nama panggilan, mata uang (IDR), zona waktu (Asia/Jakarta), preferensi sembunyikan saldo.
3. **Onboarding langkah 2 — Dompet pertama** — nama dompet, jenis (bank/e-wallet/tunai/marketplace/investasi/lainnya), saldo awal. Bisa memilih **“Gunakan data contoh”** untuk melihat dashboard terisi.
4. **Onboarding langkah 3 — Transaksi pertama (opsional)** — catat pemasukan/pengeluaran pertama atau lewati.
5. **Selesai → Dashboard** — kategori bawaan sudah tersedia; checklist onboarding tampil bila dompet/transaksi belum lengkap.

**Aturan:** kategori bawaan dibuat otomatis saat akun dibuat. Pengguna boleh melewati langkah dompet dan transaksi; dashboard menampilkan *empty state* yang mengarahkan ke aksi berikutnya. Data contoh ditandai `is_demo = true` dan dapat dihapus dengan satu aksi.

### 4.2 Pemakaian harian

1. Buka aplikasi → **Dashboard** menampilkan kekayaan bersih, saldo, pemasukan/pengeluaran bulan ini, dan peringatan.
2. Tekan tombol **+** → pilih **Pemasukan**, **Pengeluaran**, atau **Transfer**.
3. Isi nominal, dompet, kategori, tanggal, catatan, metode pembayaran, dan lampiran (opsional) → simpan.
4. Sistem memperbarui saldo dompet, dashboard, statistik, dan laporan secara otomatis.
5. Pengguna dapat membuka **Statistics** atau bertanya ke **AI Assistant** untuk memahami perubahan.

### 4.3 Transfer antar dompet

1. Tekan **+ → Transfer** (atau dari halaman Wallets).
2. Pilih dompet asal, dompet tujuan, nominal, tanggal, dan catatan.
3. Sistem menampilkan ringkasan “Saldo asal berkurang RpX, saldo tujuan bertambah RpX”.
4. Setelah disimpan: saldo asal berkurang, saldo tujuan bertambah, transaksi tercatat sebagai `transfer`, dan **tidak** masuk pemasukan/pengeluaran.

### 4.4 Mencatat investasi saham

1. Buka **Investments → Portofolio → Tambah Transaksi**.
2. Cari kode saham (mis. BBCA), pilih **Beli** atau **Jual**, isi jumlah lot, harga per lembar, biaya transaksi, tanggal, dan catatan.
3. Sistem menampilkan estimasi total, nilai pasar saat ini, dan P/L.
4. Setelah disimpan: kepemilikan, harga beli rata-rata, alokasi, dan ringkasan portofolio diperbarui.
5. Harga pasar diperbarui dari cache/API; bila gagal, harga terakhir ditampilkan dengan label waktu.

### 4.5 Target tabungan

1. Buka **Saving Goals → Tambah Target**.
2. Isi nama target, nominal target, batas waktu, ikon/warna, dan catatan.
3. Tambahkan kontribusi kapan saja → progress, sisa target, kebutuhan per bulan, dan proyeksi diperbarui.
4. Sistem menampilkan pengingat bila target mendekati tenggat atau tidak ada kontribusi.

### 4.6 Tanya AI Assistant

1. Buka **AI Assistant** → pilih pertanyaan saran atau tulis pertanyaan sendiri.
2. AI memanggil *tool* data yang relevan, lalu menjawab dengan angka, periode, dan sumber data.
3. Pengguna dapat membuka tautan ke halaman terkait (mis. transaksi kategori terbesar) atau menghapus percakapan.

---

## 5. Kebutuhan Fungsional (P0)

### FR-01 — Landing Page Publik

**Prioritas:** P0
**Route:** `/`
**Deskripsi:** Halaman publik yang menjelaskan nilai CatatDuit dan mengarahkan pengguna ke registrasi.

**Konten wajib:**
- Navbar: logo, tautan ke Fitur, Cara Kerja, Keamanan, FAQ; tombol “Masuk” dan “Mulai Gratis”.
- Hero: headline, subheadline, CTA utama, CTA sekunder, visual dashboard/mockup produk.
- Enam modul utama: Personal Finance, Analytics, Wallets, Assets, Saving Goals, Stock Portfolio.
- Bagian “Cara Kerja” 3 langkah: catat transaksi → pantau ringkasan → rencanakan & investasi.
- Sorotan AI Assistant dengan contoh pertanyaan dan jawaban (angka ilustratif diberi label).
- Bagian keamanan & privasi: RLS, enkripsi HTTPS, mode sembunyikan nominal.
- FAQ singkat dan CTA penutup; footer dengan tautan legal (Kebijakan Privasi, Syarat Layanan).

**Acceptance criteria:**
- [ ] Semua CTA “Mulai Gratis” mengarah ke `/register`; “Masuk” ke `/login`.
- [ ] Halaman dapat diakses tanpa login dan tidak memuat data pengguna.
- [ ] Tidak menampilkan testimoni, jumlah pengguna, rating, atau klaim statistik fiktif tanpa sumber.
- [ ] Responsif di 360 px, 768 px, dan 1440 px; Lighthouse performance ≥ 85, accessibility ≥ 90.
- [ ] Metadata SEO, Open Graph image, dan `sitemap.xml` tersedia.
- [ ] Pengguna yang sudah login dan membuka `/` tetap melihat landing, tetapi navbar menampilkan “Buka Dashboard”.

### FR-02 — Autentikasi & Sesi

**Prioritas:** P0
**Route:** `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/callback`

**Deskripsi:** Registrasi dan login menggunakan Supabase Auth.

**Acceptance criteria:**
- [ ] Registrasi email/password: email valid, password minimal 8 karakter dengan huruf dan angka; konfirmasi password wajib.
- [ ] Login email/password dan Google OAuth (tombol Google disembunyikan bila provider belum dikonfigurasi).
- [ ] Verifikasi email dikirim saat registrasi; pengguna diarahkan ke halaman cek email.
- [ ] Lupa password mengirim tautan reset; halaman reset memvalidasi password baru dan mengarahkan ke login.
- [ ] Route aplikasi (`/dashboard`, `/transactions`, dst.) terlindungi; pengguna anonim diarahkan ke `/login?next=...`.
- [ ] Pengguna yang sudah login dan membuka `/login` atau `/register` diarahkan ke `/dashboard`.
- [ ] Sesi dikelola via cookie SSR Supabase; logout menghapus sesi dan mengarahkan ke `/`.
- [ ] Pesan error tidak membocorkan apakah email terdaftar atau tidak.
- [ ] Password tidak pernah disimpan atau dicatat oleh aplikasi; hashing ditangani Supabase Auth.

### FR-03 — Onboarding & Profil Keuangan Dasar

**Prioritas:** P0
**Route:** `/onboarding`

**Deskripsi:** Mengumpulkan konteks minimum agar dashboard dan personalisasi berfungsi.

**Field profil:** nama panggilan, avatar (opsional), mata uang default (`IDR`), zona waktu (`Asia/Jakarta`), preferensi sembunyikan saldo, tujuan utama (opsional: dana darurat, beli aset, investasi, lainnya).

**Acceptance criteria:**
- [ ] Onboarding maksimal 3 langkah dengan progress indicator; dapat dilewati kecuali langkah profil.
- [ ] Langkah dompet pertama: nama, jenis, institusi (opsional), saldo awal ≥ 0; validasi error spesifik per field.
- [ ] Tersedia opsi “Gunakan data contoh” yang membuat data demo lengkap dan langsung menampilkan dashboard terisi.
- [ ] Data contoh ditandai `is_demo = true`; pengguna dapat menghapusnya dari Settings atau banner dashboard dengan konfirmasi.
- [ ] Kategori bawaan (7 pemasukan, 9 pengeluaran) tersedia otomatis tanpa input pengguna.
- [ ] Setelah selesai, `onboarding_completed_at` terisi dan pengguna diarahkan ke `/dashboard`.
- [ ] Pengguna dapat mengulang onboarding dari Settings tanpa menghapus data yang sudah ada.

### FR-04 — Wallet Management

**Prioritas:** P0
**Route:** `/wallets`, `/wallets/[id]`

**Deskripsi:** Mengelola sumber penyimpanan uang: rekening bank, e-wallet, tunai, saldo marketplace, rekening investasi, dan dompet lain.

**Field dompet:** nama, jenis (`bank`, `ewallet`, `cash`, `marketplace`, `investment`, `other`), institusi (mis. BCA, DANA), 4 digit terakhir nomor rekening (opsional), saldo awal, mata uang (`IDR`), warna, ikon, status default, status arsip.

**Acceptance criteria:**
- [ ] CRUD dompet; daftar menampilkan nama, jenis, institusi, saldo saat ini, dan badge “Default”.
- [ ] Total saldo seluruh dompet aktif tampil di halaman dan konsisten dengan dashboard.
- [ ] Detail dompet menampilkan saldo, grafik riwayat saldo (1M/3M/6M/ALL), dan daftar transaksi dompet dengan filter.
- [ ] Transfer antar dompet dapat dilakukan dari halaman Wallets atau tombol tambah; dompet asal dan tujuan harus berbeda.
- [ ] Dompet dengan transaksi tidak dapat dihapus permanen; pengguna diarahkan untuk mengarsipkannya.
- [ ] Dompet tanpa transaksi dapat dihapus dengan konfirmasi.
- [ ] Dompet yang diarsipkan tidak muncul di form transaksi baru, tidak dihitung dalam total saldo, tetapi riwayatnya tetap tampil di laporan.
- [ ] Dompet default tidak dapat diarsipkan sebelum pengguna memilih dompet default lain.
- [ ] Mengubah saldo awal menampilkan konfirmasi yang menjelaskan dampaknya terhadap saldo saat ini; riwayat transaksi tidak berubah dan tidak ada transaksi yang dibuat atau dihapus.
- [ ] Hanya 4 digit terakhir nomor rekening yang boleh disimpan; nomor lengkap tidak pernah diminta atau disimpan.

### FR-05 — Kategori Transaksi

**Prioritas:** P0
**Lokasi:** Settings → Kategori; dropdown di form transaksi

**Deskripsi:** Kategori pemasukan dan pengeluaran yang dapat disesuaikan.

**Kategori bawaan:**

| Pemasukan | Pengeluaran |
|---|---|
| Gaji | Makanan & Minuman |
| Freelance | Transportasi |
| Bisnis | Pendidikan |
| Penjualan | Kebutuhan Rumah Tangga |
| Investasi | Tagihan |
| Bonus | Hiburan |
| Pemasukan Lainnya | Kesehatan |
| — | Belanja |
| — | Pengeluaran Lainnya |

**Acceptance criteria:**
- [ ] Setiap pengguna mendapat 16 kategori bawaan saat akun dibuat; kategori terpisah per tipe.
- [ ] Pengguna dapat menambah, mengubah nama/ikon/warna, dan mengarsipkan kategori.
- [ ] Nama kategori unik per tipe per pengguna (case-insensitive); spasi berlebih dirapikan.
- [ ] Kategori yang sudah dipakai transaksi tidak dapat dihapus permanen; hanya dapat diarsipkan.
- [ ] Kategori arsip tidak muncul di form transaksi baru, tetapi tetap tampil di transaksi lama, filter, dan laporan.
- [ ] Kategori bawaan dapat diubah namanya; status `is_default` tetap untuk audit.
- [ ] Menghapus kategori yang tidak terpakai memerlukan konfirmasi.

### FR-06 — Pencatatan Transaksi

**Prioritas:** P0
**Route:** `/transactions`

**Deskripsi:** Mencatat pemasukan, pengeluaran, dan transfer, termasuk bukti transaksi.

**Jenis:** `income`, `expense`, `transfer`.

**Field:** jenis, nominal, tanggal & waktu transaksi, kategori (wajib untuk income/expense), dompet sumber, dompet tujuan (wajib untuk transfer), deskripsi/catatan, metode pembayaran, lampiran bukti (opsional, 1 file).

**Metode pembayaran:** Tunai, Kartu Debit, Kartu Kredit, Transfer Bank, E-Wallet, QRIS, Lainnya.

**Acceptance criteria:**
- [ ] Form tambah cepat dapat dibuka dari tombol **+** di semua halaman aplikasi; default jenis mengikuti konteks halaman.
- [ ] Input nominal menerima `25000`, `25.000`, `25rb`, `25k`, `1,5jt`, dan `1.5jt`; hasil parsing ditampilkan sebelum disimpan.
- [ ] Nominal wajib > 0 dan maksimal 15 digit; validasi menolak `0`, negatif, huruf, dan desimal lebih dari 2 angka.
- [ ] Tanggal transaksi default sekarang (Asia/Jakarta); tanggal di masa depan ditolak dengan pesan “Transaksi terjadwal belum tersedia”.
- [ ] Pemasukan menambah saldo dompet; pengeluaran mengurangi saldo dompet; transfer memindahkan saldo tanpa memengaruhi pemasukan/pengeluaran.
- [ ] Jika saldo dompet asal tidak cukup, sistem menampilkan peringatan dan meminta konfirmasi; saldo negatif ditandai merah di UI.
- [ ] Setiap simpan menggunakan `idempotency_key` untuk mencegah transaksi ganda saat klik ganda/retry.
- [ ] Lampiran menerima JPG, PNG, WebP, atau PDF maksimal 5 MB; disimpan di bucket privat; ditampilkan via signed URL.
- [ ] Daftar transaksi mendukung pencarian deskripsi, filter jenis/dompet/kategori/rentang tanggal, urutan terbaru, dan pagination 20/50 per halaman.
- [ ] Edit dan hapus transaksi memperbarui saldo dompet secara atomik; transfer yang diedit tidak boleh mengubah jenis menjadi income/expense.
- [ ] Menghapus transaksi memerlukan konfirmasi dan menghapus lampiran terkait.
- [ ] Ringkasan di atas daftar menampilkan total pemasukan, pengeluaran, dan jumlah transaksi sesuai filter aktif.
- [ ] Empty state, loading skeleton, error state dengan tombol “Coba lagi”, dan toast sukses tersedia.
- [ ] Di mobile, form dapat digunakan satu tangan; target sentuh minimal 44×44 px.

### FR-07 — Dashboard

**Prioritas:** P0
**Route:** `/dashboard`

**Deskripsi:** Ringkasan kondisi keuangan dalam satu layar.

**Komponen wajib:**
- Sapaan berdasarkan waktu + nama pengguna; pemilih periode bulan; tombol mode privasi; notifikasi peringatan.
- **KPI utama:** Kekayaan Bersih, Total Saldo, Pemasukan Bulan Ini, Pengeluaran Bulan Ini, Arus Kas Bersih + Saving Rate.
- **Dompet Anda:** 3–4 dompet teratas + “Lihat Semua”.
- **Grafik Kekayaan Bersih:** 6/12 bulan dari snapshot.
- **Grafik Pemasukan vs Pengeluaran:** 6 bulan terakhir.
- **Komposisi Pengeluaran:** donut kategori bulan ini.
- **Transaksi Terbaru:** 5–8 transaksi terakhir.
- **Target Tabungan:** hingga 3 goal dengan progress bar.
- **Ringkasan Portofolio Saham:** nilai pasar, biaya perolehan, unrealized P/L, top gainer/loser, dan tautan ke Investments.
- **Perlu Perhatian:** pengeluaran > pemasukan, lonjakan kategori, target mendekati tenggat, harga saham stale.

**Acceptance criteria:**
- [ ] Kekayaan Bersih = total saldo dompet aktif + nilai aset non-kas + nilai pasar portofolio saham.
- [ ] Setiap KPI dapat diklik menuju halaman detail yang relevan.
- [ ] Delta KPI membandingkan periode setara: bulan berjalan tanggal 1–hari ini vs bulan lalu tanggal 1–tanggal yang sama.
- [ ] Grafik kekayaan memakai snapshot harian; bila snapshot belum cukup, tampilkan empty state yang menjelaskan.
- [ ] Mode privasi menyembunyikan seluruh nominal di KPI, dompet, transaksi, goal, portofolio, grafik (sumbu & tooltip), dan notifikasi; status tersimpan di profil dan tidak berkedip saat halaman dimuat.
- [ ] Perubahan transaksi, transfer, aset, goal, atau portofolio langsung tercermin setelah refresh/navigasi.
- [ ] Empty state untuk pengguna baru: checklist “Tambah dompet”, “Catat transaksi pertama”, “Buat target tabungan”, “Tambah saham”.
- [ ] Loading skeleton untuk setiap kartu; error state tidak membuat seluruh dashboard kosong.
- [ ] Tersedia tautan cepat ke AI Assistant dengan pertanyaan kontekstual.

### FR-08 — Financial Analytics (Statistics)

**Prioritas:** P0
**Route:** `/statistics`

**Deskripsi:** Analisis kebiasaan dan kondisi keuangan berdasarkan riwayat transaksi.

**Filter periode:** Bulan ini, Bulan lalu, 3 bulan, 6 bulan, 12 bulan, Tahun ini, dan rentang kustom (maksimal 5 tahun).

**Konten wajib:**
- Ringkasan: total pemasukan, total pengeluaran, arus kas bersih, saving rate, rata-rata pemasukan bulanan, rata-rata pengeluaran bulanan, jumlah transaksi, rata-rata nilai transaksi.
- Kategori pengeluaran terbesar + daftar kategori dengan nominal, persentase, dan perubahan vs periode sebelumnya.
- Grafik tren pemasukan & pengeluaran (harian/mingguan/bulanan sesuai rentang).
- Perbandingan pengeluaran antarbulan (bar chart + tabel).
- Kalender aktivitas transaksi (heatmap intensitas pengeluaran/pemasukan harian).
- Tabel ringkasan bulanan (pemasukan, pengeluaran, net, saving rate) dan ringkasan tahunan.
- Peringatan: pengeluaran melebihi pemasukan; lonjakan kategori tidak wajar; penurunan saving rate.

**Acceptance criteria:**
- [ ] Transfer tidak dihitung sebagai pemasukan atau pengeluaran di seluruh analisis.
- [ ] Perbandingan periode selalu memakai panjang periode yang setara; persentase delta ditampilkan 1 desimal.
- [ ] Jika periode pembanding bernilai 0, tampilkan “baru” atau “—” dan bukan pembagian tak hingga.
- [ ] Saving rate = `(pemasukan − pengeluaran) ÷ pemasukan × 100%`; jika pemasukan = 0, tampilkan “N/A”.
- [ ] Kalender menampilkan intensitas harian dan tooltip nominal; hari tanpa transaksi tetap tampil netral.
- [ ] Kategori arsip tetap muncul di analisis historis dengan label arsip.
- [ ] Pengguna dapat mengeklik kategori untuk melihat daftar transaksi terfilter.
- [ ] Peringatan dihitung deterministik sesuai ambang di §6.6 dan memiliki tautan tindakan.
- [ ] Grafik memiliki alternatif teks/tabel; warna tidak menjadi satu-satunya pembeda.
- [ ] Empty state jelas bila rentang tidak memiliki transaksi.

### FR-09 — Asset Management

**Prioritas:** P0
**Route:** `/assets`

**Deskripsi:** Mencatat dan memantau aset non-kas, serta menampilkan kas dan saham sebagai kategori turunan.

**Kategori aset yang dapat diinput:** Emas, Reksa Dana, Obligasi, Properti, Kendaraan, Aset Lainnya.
**Kategori turunan (read-only):** Kas & Tabungan (dari total saldo dompet aktif), Saham (dari nilai pasar portofolio).

**Field aset:** nama, kategori, tanggal pembelian, harga perolehan total, jumlah/kuantitas, satuan (gram, unit, m², lembar, lainnya), nilai saat ini total, sumber valuasi (`manual`/`api`), catatan.

**Acceptance criteria:**
- [ ] CRUD aset non-kas; kategori `cash` dan `stock` tidak tersedia di form aset untuk mencegah duplikasi.
- [ ] Total nilai aset = total saldo dompet + nilai aset non-kas + nilai pasar saham.
- [ ] Halaman menampilkan total nilai aset, jumlah jenis aset, distribusi per kategori (donut), profil likuiditas sederhana (likuid/semi-likuid/tidak likuid), dan daftar aset.
- [ ] Setiap aset menampilkan harga perolehan, nilai saat ini, perubahan nilai (Rp), perubahan nilai (%), dan porsi terhadap total aset.
- [ ] Perubahan nilai aset = `nilai saat ini − harga perolehan`; persentase memakai harga perolehan sebagai penyebut (jika 0, tampilkan “—”).
- [ ] Memperbarui nilai saat ini menambahkan entri riwayat valuasi (`asset_valuations`) dan memperbarui snapshot kekayaan.
- [ ] Aset dengan nilai saat ini kosong dianggap belum divaluasi; tidak dihitung sebagai 0 tanpa peringatan.
- [ ] Pencarian dan filter kategori; urutan berdasarkan nilai, perubahan, atau tanggal beli.
- [ ] Menghapus aset memerlukan konfirmasi; riwayat snapshot historis tidak diubah.
- [ ] Untuk aset yang dapat divaluasi via API (emas), MVP hanya mendukung input manual; auto-valuasi P1.
- [ ] Empty state menampilkan kategori turunan (kas & saham) bila sudah ada, atau ajakan menambah aset pertama.

### FR-10 — Saving Goals

**Prioritas:** P0
**Route:** `/saving-goals`, `/saving-goals/[id]`

**Deskripsi:** Merencanakan target tabungan dan memantau progress.

**Field target:** nama, nominal target, tanggal mulai, batas waktu, ikon, warna, catatan, status (`active`, `achieved`, `archived`).
**Field kontribusi:** nominal, tanggal, catatan.

**Acceptance criteria:**
- [ ] CRUD target; target wajib > 0 dan batas waktu ≥ tanggal mulai.
- [ ] Pengguna dapat menambah, mengubah, dan menghapus kontribusi; `saved_amount` dihitung dari total kontribusi.
- [ ] Progress % = `min(saved ÷ target × 100, 100)`; jika saved > target, tampilkan badge “Target terlampaui” beserta kelebihannya.
- [ ] Halaman detail menampilkan progress bar/lingkaran, sisa target, kebutuhan per bulan, proyeksi selesai, grafik kontribusi, dan riwayat kontribusi.
- [ ] Status otomatis menjadi `achieved` saat saved ≥ target; jika target diedit naik setelah tercapai, status kembali `active`.
- [ ] Target yang melewati batas waktu dan belum tercapai diberi status “Terlambat” (bukan dihapus).
- [ ] **Kontribusi goal adalah earmark dan tidak mengurangi saldo dompet.** UI menjelaskan hal ini di form kontribusi.
- [ ] Pengingat in-app muncul jika: (a) deadline ≤ 30 hari dan progress < 80%, atau (b) tidak ada kontribusi ≥ 30 hari, atau (c) proyeksi selesai melewati deadline.
- [ ] Target dapat diarsipkan; target arsip tidak muncul di dashboard tetapi riwayatnya tetap ada.
- [ ] Grafik progress dan riwayat kontribusi ramah mobile; empty state mengarahkan ke pembuatan target pertama.

### FR-11 — Stock Portfolio Tracking

**Prioritas:** P0
**Route:** `/investments` (tab: `portfolio`, `watchlist`, `transactions`, `dividends`), `/investments/[symbol]`

**Deskripsi:** Mencatat kepemilikan saham secara manual dan memantau performa berdasarkan harga pasar.

**Tab Portofolio:**
- Ringkasan total: nilai pasar, biaya perolehan, unrealized P/L (Rp & %), realized P/L, total dividen, total return.
- Tabel kepemilikan: kode, nama perusahaan, lots, harga beli rata-rata, harga terkini, nilai pasar, unrealized P/L (Rp & %), bobot portofolio.
- Alokasi portofolio per saham (donut) dan grafik performa (1M/3M/6M/1Y/ALL).
- Tombol “Tambah Transaksi” (beli/jual) dan “Refresh Harga” dengan cooldown.

**Tab Watchlist:**
- Daftar saham yang dipantau beserta harga terakhir, perubahan harian (Rp & %), waktu update, dan catatan.
- Tambah/hapus saham dari master; pencarian kode/nama; urutan default terbaru ditambahkan.

**Tab Riwayat Transaksi:**
- Daftar transaksi beli/jual: tanggal, kode, jenis, lots, harga per lembar, biaya, total, catatan.
- Filter kode, jenis, rentang tanggal; edit/hapus dengan konfirmasi.

**Tab Dividen:**
- Daftar dividen: tanggal bayar, kode, nominal bersih, catatan.
- Total dividen per saham dan keseluruhan; tambah/edit/hapus.

**Detail Saham (`/investments/[symbol]`):**
- Harga terkini, perubahan harian, persentase, waktu update, label delayed/stale.
- Grafik historis 1M/3M/6M/1Y.
- Info perusahaan: nama, bursa, sektor.
- Posisi pengguna: lots, avg cost, nilai pasar, unrealized P/L, riwayat transaksi, dividen.

**Acceptance criteria:**
- [ ] Menambah pembelian menambah lots, menghitung ulang avg cost, dan memperbarui nilai pasar/P/L.
- [ ] Menjual saham mengurangi lots; penjualan melebihi lots yang dimiliki ditolak dengan pesan spesifik.
- [ ] Edit/hapus transaksi saham menghitung ulang seluruh posisi secara kronologis; jika pada titik mana pun lots menjadi negatif, perubahan ditolak.
- [ ] Avg cost memakai metode moving average dan memasukkan biaya beli; biaya jual mengurangi realized P/L.
- [ ] Harga terkini diambil dari cache/API; bila tidak tersedia, gunakan `previous_close`; bila keduanya tidak ada, nilai pasar memakai biaya perolehan dan ditandai “valuasi memakai harga perolehan”.
- [ ] Harga yang lebih tua dari ambang stale ditampilkan dengan badge “Data tertunda” dan timestamp.
- [ ] Kalkulator P/L tampil di modal transaksi: estimasi total, nilai pasar, unrealized P/L, dan realized P/L (untuk penjualan).
- [ ] Watchlist tidak memengaruhi kepemilikan atau kekayaan bersih.
- [ ] Dividen menambah total dividen dan total return, tetapi tidak mengubah saldo dompet secara otomatis.
- [ ] Kode saham harus ada di master `stocks`; pencarian menampilkan kode dan nama perusahaan.
- [ ] Semua angka konsisten dengan ringkasan dashboard dan laporan.

### FR-12 — Integrasi & Cache Data Pasar

**Prioritas:** P0
**Lokasi:** Server-only (`lib/market-data/*`, route cron)

**Deskripsi:** Mengambil harga saham, data historis, dan profil perusahaan dari penyedia API melalui adapter.

**Interface adapter:**
- `searchSymbols(query)`
- `getQuote(symbol)`
- `getQuotes(symbols[])`
- `getHistory(symbol, range)`
- `getCompanyProfile(symbol)`

**Acceptance criteria:**
- [ ] Tidak ada pemanggilan API pasar langsung dari browser; semua permintaan melalui server.
- [ ] API key pasar hanya di environment server (`MARKET_DATA_API_KEY`), tidak pernah memakai prefix `NEXT_PUBLIC_`.
- [ ] Harga quote di-cache di tabel `stocks`; TTL 5 menit saat jam bursa dan 30 menit di luar jam bursa.
- [ ] Data historis di-cache di `stock_price_history` per simbol per hari; tidak diambil ulang pada hari yang sama.
- [ ] Refresh on-demand menggunakan *single-flight lock* agar banyak pengguna tidak memicu fetch bersamaan untuk simbol yang sama.
- [ ] Cron memperbarui quote untuk simbol yang ada di holding/watchlist pengguna aktif minimal setiap 10 menit pada jam bursa.
- [ ] Jika penyedia gagal/timeout, sistem memakai cache terakhir, menandai stale, dan tidak menampilkan error halaman penuh.
- [ ] Circuit breaker: setelah 3 kegagalan berurutan, penyedia dilewati selama 5 menit dan sistem memakai cache.
- [ ] Setiap quote menyimpan `price_source` dan `last_price_at`; UI menampilkan waktu pembaruan dalam WIB.
- [ ] Mode pengembangan tanpa API key memakai `MockMarketDataProvider` dengan harga deterministik dan label jelas “Harga simulasi”.
- [ ] Data master saham awal mencakup minimal: BBCA, BBRI, BMRI, TLKM, ASII, ANTM, BBNI, UNVR, ICBP, INDF.
- [ ] Log error penyedia tidak memuat API key atau data pengguna.

### FR-13 — AI Financial Assistant

**Prioritas:** P0
**Route:** `/assistant`, `/assistant/[conversationId]`
**API:** `/api/ai/chat` (streaming)

**Deskripsi:** Chat yang menjawab pertanyaan keuangan berdasarkan data pengguna melalui *tool calling*.

**Pertanyaan yang wajib dijawab benar:**
1. “Bagaimana kondisi keuangan saya bulan ini?”
2. “Berapa total kekayaan saya saat ini?”
3. “Saham apa yang memberikan keuntungan terbesar?”
4. “Berapa pengeluaran terbesar bulan ini?”
5. “Berapa lama lagi target tabungan saya tercapai?”
6. “Bagaimana perkembangan aset saya selama enam bulan terakhir?”
7. “Kategori apa yang pengeluarannya naik paling tinggi bulan ini?”

**Acceptance criteria:**
- [ ] UI chat memiliki daftar percakapan, tombol “Percakapan Baru”, riwayat pesan, pertanyaan saran, streaming jawaban, tombol berhenti, dan hapus percakapan.
- [ ] AI memanggil tool data melalui server; `user_id` selalu diambil dari sesi, bukan dari argumen yang diberikan LLM.
- [ ] Setiap jawaban menyebut periode dan sumber data (mis. “Dashboard, Desember 2026”).
- [ ] Angka pada jawaban identik dengan hasil tool/rule engine; LLM tidak menghitung ulang angka.
- [ ] Jika data tidak cukup, AI menjawab “Data belum cukup” dan memberikan checklist data yang perlu dilengkapi.
- [ ] Pertanyaan di luar domain keuangan pengguna ditolak dengan sopan dan singkat.
- [ ] AI tidak memberikan jaminan return; jawaban tentang saham/investasi menyertakan disclaimer singkat “Bukan rekomendasi investasi”.
- [ ] Percakapan disimpan di `ai_conversations` dan `ai_messages`; pengguna dapat menghapus percakapan.
- [ ] Kuota default 30 pesan pengguna per hari per akun; saat habis, tampilkan pesan kuota dan sisa waktu reset.
- [ ] Timeout LLM 15 detik; jika gagal, tampilkan ringkasan deterministik dari rule engine dan label “Mode ringkasan otomatis”.
- [ ] Input dibatasi 1.000 karakter; pesan di luar itu ditolak dengan pesan jelas.
- [ ] Respons p95 ≤ 6 detik untuk jawaban non-streaming selesai; streaming mulai menampilkan token ≤ 2 detik setelah permintaan diterima.
- [ ] Tidak ada data sensitif (email, nomor rekening, API key) yang dikirim ke LLM; gunakan agregat dan ID internal.

### FR-14 — Reports & Export

**Prioritas:** P0
**Route:** `/reports`
**API:** `/api/export/pdf`, `/api/export/xlsx`, `/api/export/csv`

**Deskripsi:** Laporan keuangan yang dapat dipratinjau dan diekspor.

**Jenis laporan:**
- **Laporan Bulanan** — ringkasan pemasukan, pengeluaran, arus kas bersih, saving rate, komposisi kategori, saldo dompet, alokasi aset, ringkasan portofolio, progress goal.
- **Laporan Tahunan** — ringkasan 12 bulan, total per kategori, rata-rata bulanan, pertumbuhan kekayaan.
- **Rentang Kustom** — maksimal 5 tahun.
- **Export Transaksi (CSV)** — data mentah transaksi sesuai filter.

**Acceptance criteria:**
- [ ] Halaman Reports menampilkan pratinjau laporan di layar sebelum export.
- [ ] Export PDF berisi header (nama pengguna, periode, tanggal dibuat), ringkasan, grafik/tabel utama, dan footer disclaimer “Laporan dibuat otomatis, bukan dokumen resmi”.
- [ ] Export Excel (`.xlsx`) memiliki sheet: Ringkasan, Pemasukan, Pengeluaran, Transfer, Dompet, Aset, Portofolio, Goals.
- [ ] Export CSV transaksi memakai UTF-8 dengan BOM dan delimiter koma; kolom: tanggal, jenis, kategori, dompet, dompet tujuan, nominal, metode pembayaran, deskripsi.
- [ ] Nama file: `CatatDuit_Laporan_Bulanan_2026-12.pdf`, `CatatDuit_Laporan_Tahunan_2026.xlsx`, `CatatDuit_Transaksi_2026-12-01_2026-12-31.csv`.
- [ ] Angka pada export identik dengan yang tampil di aplikasi untuk filter yang sama.
- [ ] Export dibatasi 10.000 baris transaksi per file; jika melebihi, pengguna diminta mempersempit rentang.
- [ ] Proses export menampilkan loading state dan error state; file diunduh via signed URL atau blob, bukan URL publik permanen.
- [ ] Saat mode privasi aktif, pengguna diminta konfirmasi bahwa file export akan berisi nominal asli.
- [ ] Tanggal dan nominal mengikuti format Indonesia; zona waktu Asia/Jakarta.

### FR-15 — Settings & Preferensi

**Prioritas:** P0
**Route:** `/settings` (tab: `profile`, `categories`, `preferences`, `security`, `integrations`)

**Deskripsi:** Pengaturan akun, kategori, preferensi, keamanan, dan status integrasi.

**Acceptance criteria:**
- [ ] Tab Profil: ubah nama panggilan, avatar (maks. 2 MB), zona waktu, mata uang (IDR read-only di MVP); email ditampilkan read-only.
- [ ] Tab Kategori: mengelola kategori pemasukan/pengeluaran sesuai FR-05.
- [ ] Tab Preferensi: toggle “Sembunyikan saldo secara default”, format tanggal, bahasa (Indonesia; English P1), dan opsi hapus data contoh.
- [ ] Tab Keamanan: ubah password, logout dari semua perangkat, hapus akun.
- [ ] Hapus akun memerlukan konfirmasi dengan mengetik “HAPUS”; menghapus auth user, seluruh data milik pengguna (cascade), dan file di Storage; pengguna diarahkan ke landing.
- [ ] Tab Integrasi: status penyedia data saham (aktif/mock), waktu sinkron terakhir, status penyedia AI; **tidak menampilkan API key**.
- [ ] Perubahan preferensi tersimpan dan langsung berlaku; mode privasi tidak menimbulkan flicker saat reload.
- [ ] Semua aksi destruktif memakai dialog konfirmasi yang menjelaskan dampak.

### 5.1 Fitur P1/P2

| ID | Fitur | Prioritas | Ringkasan |
|---|---|---|---|
| FR-16 | OCR struk & input bahasa natural | P1 | Foto struk atau kalimat “kopi 25rb pakai BCA” menjadi draft transaksi yang dikonfirmasi pengguna |
| FR-17 | Transaksi berulang & pengingat | P1 | Transaksi rutin bulanan/mingguan, pengingat tagihan, dan notifikasi jatuh tempo |
| FR-18 | Anggaran per kategori | P1 | Batas pengeluaran bulanan per kategori dengan progress dan peringatan |
| FR-19 | Liabilitas (utang/piutang) | P1 | Catat utang/piutang, jatuh tempo, pembayaran; net worth menjadi aset − liabilitas |
| FR-20 | Auto-valuasi emas & aset pasar | P1 | Harga emas via API dan pembaruan nilai aset otomatis |
| FR-21 | PWA & offline mode | P1 | Installable, baca data offline, antrean input transaksi saat koneksi putus |
| FR-22 | Multi-currency & nilai tukar | P1 | Dompet/aset dalam mata uang lain, konversi ke IDR via API FX |
| FR-23 | Aksi korporasi & impor portofolio | P1 | Stock split, bonus share, dividen saham, impor CSV transaksi sekuritas |
| FR-24 | Laporan terjadwal via email | P1 | Kirim laporan bulanan otomatis ke email pengguna |
| FR-25 | Price alert & watchlist alert | P1 | Notifikasi saat harga menyentuh batas atau berubah signifikan |
| FR-26 | Bot Telegram/WhatsApp | P2 | Input transaksi via chat dengan konfirmasi |
| FR-27 | Kolaborasi keluarga | P2 | Workspace bersama, peran owner/member, dompet bersama |
| FR-28 | Integrasi broker/open finance | P2 | Sinkronisasi read-only portofolio dan rekening |
| FR-29 | Simulasi & rekomendasi investasi lanjutan | P2 | What-if alokasi, proyeksi pertumbuhan, dengan disclaimer kepatuhan |
| FR-30 | Billing & langganan | P2 | Paket gratis/premium, pembayaran, dan kuota AI |

---

## 6. Aturan Bisnis & Perhitungan

### 6.1 Formula inti

```
total saldo dompet   = Σ wallets.current_balance (dompet aktif)
nilai aset non-kas   = Σ assets.current_value (aset yang sudah divaluasi)
nilai portofolio     = Σ (holding.lots × 100 × last_price)
kekayaan bersih      = total saldo dompet + nilai aset non-kas + nilai portofolio

pemasukan bulanan    = Σ transactions.amount (type = income, periode)
pengeluaran bulanan  = Σ transactions.amount (type = expense, periode)
arus kas bersih      = pemasukan − pengeluaran
saving rate          = (pemasukan − pengeluaran) ÷ pemasukan × 100%

rata-rata bulanan    = total dalam rentang ÷ jumlah bulan kalender yang disentuh rentang
delta KPI            = (nilai periode ini − nilai pembanding) ÷ |nilai pembanding| × 100%
```

**Catatan:**
- `transfer` tidak pernah masuk `pemasukan` atau `pengeluaran`.
- MVP tidak memiliki liabilitas; `kekayaan bersih = total aset`. Saat liabilitas tersedia (P1): `kekayaan bersih = total aset − total liabilitas`.
- Pada `net_worth_snapshots`: `wallets_total` = total saldo dompet, `assets_total` = nilai aset non-kas, `investments_total` = nilai pasar portofolio, dan `net_worth` = penjumlahan ketiganya.
- Bulan berjalan untuk delta KPI dibandingkan dengan potongan bulan sebelumnya yang setara (tanggal 1–hari ini vs tanggal 1–tanggal yang sama).

### 6.2 Portofolio saham

```
lembar saham            = lots × 100
nilai pasar             = lembar saham × last_price
biaya perolehan         = lembar saham × avg_cost_per_share
unrealized P/L          = nilai pasar − biaya perolehan
unrealized P/L %        = unrealized P/L ÷ biaya perolehan × 100%
realized P/L (jual)     = ((harga_jual − avg_cost) × lots × 100) − fee_jual
total return portofolio = unrealized P/L + realized P/L + total dividen
bobot saham             = nilai pasar saham ÷ total nilai pasar portofolio × 100%
```

**Average cost (moving average):**

```
avg_cost_baru = (lembar_lama × avg_cost_lama + lots_beli × 100 × harga_beli + fee_beli)
                ÷ (lembar_lama + lots_beli × 100)
```

- Saat menjual, `avg_cost_per_share` tidak berubah; jika seluruh lots terjual, `avg_cost_per_share` direset ke 0.
- Biaya beli (`fee_beli`) menambah biaya perolehan; biaya jual (`fee_jual`) mengurangi hasil penjualan dan realized P/L.
- Seluruh transaksi dihitung ulang secara kronologis (tanggal, lalu `created_at`) setiap ada perubahan.
- Jika pada titik mana pun lots menjadi negatif, transaksi ditolak.
- Harga pasar memakai `last_price`; fallback ke `previous_close`; jika tidak ada keduanya, nilai pasar memakai biaya perolehan dengan badge “valuasi memakai harga perolehan”.

### 6.3 Aset & target tabungan

```
perubahan nilai aset   = current_value − purchase_price
perubahan nilai aset % = (current_value − purchase_price) ÷ purchase_price × 100%
porsi aset             = nilai aset ÷ total nilai aset × 100%

saved goal             = Σ goal_contributions.amount
progress goal %        = min(saved ÷ target × 100, 100)
sisa target            = max(target − saved, 0)
bulan tersisa          = max(ceil((deadline − hari ini) ÷ 30), 1)
kebutuhan per bulan    = sisa target ÷ bulan tersisa
proyeksi selesai       = hari ini + ceil(sisa ÷ rata-rata kontribusi 3 bulan terakhir) bulan
```

- `purchase_price` dan `current_value` adalah nilai total aset, bukan harga per satuan.
- Aset tanpa `current_value` berstatus “belum divaluasi” dan tidak dihitung sebagai 0 tanpa peringatan.
- Goal dianggap **on-track** jika proyeksi selesai ≤ deadline; jika rata-rata kontribusi 3 bulan terakhir = 0, status “belum ada data”.
- Kontribusi goal tidak mengubah saldo dompet.

### 6.4 Periode, waktu, pembulatan, dan format

- Zona waktu default dan perhitungan laporan: **Asia/Jakarta (WIB)**. Database menyimpan `TIMESTAMPTZ`.
- Batas bulan mengikuti kalender lokal pengguna: tanggal 1 pukul 00:00:00 hingga tanggal terakhir pukul 23:59:59 WIB.
- Uang disimpan sebagai `NUMERIC(16,2)` di PostgreSQL; perhitungan di TypeScript memakai `decimal.js`, bukan floating point.
- Tampilan IDR tanpa desimal: `Rp8.000.000`; nominal negatif: `-Rp10.000`; mode privasi: `Rp••••••`.
- Persentase 1 desimal dengan koma: `37,5%`; delta positif memakai tanda `+`, negatif `−`.
- Harga saham IDX ditampilkan dalam rupiah tanpa desimal: `Rp9.750`; lots selalu bilangan bulat.
- Tanggal: `20 Des 2026`; tanggal + waktu: `20 Des 2026, 14:05 WIB`.
- Pembulatan hanya dilakukan saat tampilan/export; nilai mentah tetap disimpan untuk perhitungan lanjutan.

### 6.5 Validasi & edge case

| Kasus | Perilaku |
|---|---|
| Nominal ≤ 0 atau bukan angka | Tolak simpan; tampilkan error di field |
| Tanggal transaksi di masa depan | Tolak; tawarkan fitur terjadwal (P1) |
| Transfer ke dompet yang sama | Tolak; minta pilih dompet tujuan berbeda |
| Dompet asal tidak cukup | Tampilkan peringatan; lanjut hanya setelah konfirmasi; saldo negatif ditandai merah |
| Hapus dompet yang punya transaksi | Tolak; tawarkan arsipkan |
| Hapus kategori yang dipakai transaksi | Tolak; tawarkan arsipkan |
| Transaksi pada dompet/kategori arsip | Tolak untuk transaksi baru; data lama tetap tampil |
| Klik simpan ganda / retry jaringan | `idempotency_key` mencegah duplikasi |
| Lampiran > 5 MB atau tipe tidak didukung | Tolak dengan pesan format & ukuran |
| Jual saham melebihi lots | Tolak; tampilkan lots tersedia |
| Edit transaksi saham membuat lots negatif di tengah riwayat | Tolak seluruh perubahan; jelaskan transaksi penyebab |
| Harga saham tidak tersedia | Fallback `previous_close`; jika tidak ada, pakai biaya perolehan + badge |
| Harga saham stale | Tampilkan harga cache + label “Data tertunda” dan waktu update |
| Penyedia API gagal/timeout | Pakai cache; jangan crash; catat log error tanpa API key |
| Pemasukan periode = 0 | Saving rate “N/A”, bukan pembagian nol |
| Periode pembanding = 0 | Delta “baru”/“—”, bukan tak hingga |
| Target tabungan melewati deadline | Status “Terlambat”; progress tetap dihitung |
| Target tabungan diedit setelah tercapai | Status kembali `active` bila target > saved |
| Kategori/dompet diarsipkan | Tidak muncul di form baru; tetap di laporan historis |
| Data contoh dihapus | Hanya baris `is_demo = true` milik pengguna yang dihapus |
| Mode privasi aktif saat export | Minta konfirmasi bahwa file berisi nominal asli |
| Akses data pengguna lain | Ditolak RLS; tidak ada kebocoran lewat pesan error |

### 6.6 Kategori bawaan & parameter default

**Kategori:** lihat tabel di FR-05 (7 pemasukan, 9 pengeluaran).

| Parameter | Default MVP |
|---|---|
| Zona waktu | Asia/Jakarta |
| Mata uang | IDR |
| TTL quote saham — jam bursa | 5 menit |
| TTL quote saham — luar jam bursa | 30 menit |
| Ambang quote stale (jam bursa) | 15 menit |
| Cooldown refresh manual | 60 detik per pengguna |
| Batch quote maksimum | 50 simbol per request |
| Ukuran lampiran transaksi | 5 MB; JPG/PNG/WebP/PDF |
| Kuota AI | 30 pesan pengguna/hari |
| Ambang lonjakan kategori | Naik ≥ 40% vs rata-rata 3 bulan sebelumnya **dan** selisih ≥ Rp200.000 |
| Pengingat goal | Deadline ≤ 30 hari & progress < 80%, atau tidak ada kontribusi ≥ 30 hari |
| Batas export | 10.000 baris transaksi per file |
| Jam bursa acuan | Senin–Jumat, 09:00–16:00 WIB (hari libur mengikuti kalender bursa) |

---

## 7. Model Data

### 7.1 Entitas utama

| Entitas | Field kunci | Relasi |
|---|---|---|
| `profiles` | `id` (= `auth.users.id`), `full_name`, `avatar_url`, `currency`, `timezone`, `locale`, `hide_balances`, `onboarding_completed_at`, `created_at`, `updated_at` | 1–1 `auth.users` |
| `wallets` | `id`, `user_id`, `name`, `type`, `institution`, `account_number_last4`, `initial_balance`, `current_balance`, `currency`, `color`, `icon`, `is_default`, `is_archived`, `created_at`, `updated_at` | N–1 `profiles` |
| `categories` | `id`, `user_id`, `name`, `type` (`income`/`expense`), `icon`, `color`, `is_default`, `is_archived`, `sort_order` | N–1 `profiles` |
| `transactions` | `id`, `user_id`, `type` (`income`/`expense`/`transfer`), `amount`, `occurred_at`, `category_id`, `wallet_id`, `to_wallet_id`, `description`, `payment_method`, `receipt_path`, `idempotency_key`, `created_at`, `updated_at` | N–1 `wallets` (asal), N–1 `wallets` (tujuan), N–1 `categories` |
| `assets` | `id`, `user_id`, `name`, `category` (`gold`/`mutual_fund`/`bond`/`property`/`vehicle`/`other`), `purchase_date`, `purchase_price`, `quantity`, `unit`, `current_value`, `valuation_source`, `valuation_updated_at`, `notes`, `created_at`, `updated_at` | N–1 `profiles`; 1–N `asset_valuations` |
| `asset_valuations` | `id`, `user_id`, `asset_id`, `value`, `valued_at`, `note` | N–1 `assets` |
| `saving_goals` | `id`, `user_id`, `name`, `target_amount`, `deadline`, `start_date`, `status`, `icon`, `color`, `notes`, `created_at`, `updated_at` | N–1 `profiles`; 1–N `goal_contributions` |
| `goal_contributions` | `id`, `user_id`, `goal_id`, `amount`, `contributed_at`, `note` | N–1 `saving_goals` |
| `stocks` | `symbol` (PK), `name`, `exchange`, `sector`, `currency`, `logo_url`, `last_price`, `previous_close`, `last_price_at`, `price_source`, `is_active` | Master global; read-only untuk client |
| `stock_price_history` | `id`, `symbol`, `trade_date`, `open`, `high`, `low`, `close`, `volume`, `source`, `fetched_at` | N–1 `stocks`; unik `(symbol, trade_date)` |
| `portfolio_transactions` | `id`, `user_id`, `symbol`, `type` (`buy`/`sell`), `lots`, `price_per_share`, `fee`, `transaction_date`, `note`, `created_at`, `updated_at` | N–1 `profiles`, N–1 `stocks` |
| `portfolio_holdings` (view/cache) | `user_id`, `symbol`, `lots`, `avg_cost_per_share`, `cost_basis`, `last_price`, `market_value`, `unrealized_pl`, `unrealized_pl_pct`, `realized_pl`, `dividends_total` | Turunan dari `portfolio_transactions` + `stocks` |
| `watchlist` | `id`, `user_id`, `symbol`, `note`, `created_at` | N–1 `profiles`, N–1 `stocks`; unik `(user_id, symbol)` |
| `dividends` | `id`, `user_id`, `symbol`, `amount`, `payment_date`, `note`, `created_at` | N–1 `profiles`, N–1 `stocks` |
| `net_worth_snapshots` | `id`, `user_id`, `snapshot_date`, `wallets_total`, `assets_total`, `investments_total`, `net_worth`, `created_at` | Unik `(user_id, snapshot_date)` |
| `portfolio_snapshots` | `id`, `user_id`, `snapshot_date`, `market_value`, `cost_basis`, `unrealized_pl`, `created_at` | Unik `(user_id, snapshot_date)` |
| `ai_conversations` | `id`, `user_id`, `title`, `created_at`, `updated_at` | 1–N `ai_messages` |
| `ai_messages` | `id`, `conversation_id`, `user_id`, `role` (`user`/`assistant`), `content`, `tool_calls` (JSONB), `tokens_in`, `tokens_out`, `created_at` | N–1 `ai_conversations` |

### 7.2 Aturan data

- Semua tabel milik pengguna memiliki `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, `created_at`, dan `updated_at` (kecuali tabel append-only).
- Trigger `handle_new_user` membuat baris `profiles` dan 16 kategori bawaan setiap kali pengguna baru terdaftar.
- Uang memakai `NUMERIC(16,2)`; harga per lembar saham `NUMERIC(16,2)`; lots `INTEGER`; kuantitas aset `NUMERIC(18,6)`; persentase dihitung di query/aplikasi.
- Waktu memakai `TIMESTAMPTZ`; ID memakai `UUID` (kecuali `stocks.symbol` sebagai PK alami).
- Semua tabel milik pengguna memiliki `is_demo BOOLEAN NOT NULL DEFAULT FALSE` untuk pembersihan data contoh satu klik.
- `wallets.current_balance` adalah cache dari `initial_balance + Σ income − Σ expense + Σ transfer masuk − Σ transfer keluar`. Cache diperbarui atomik dalam transaksi database yang sama dengan perubahan transaksi; fungsi rekonsiliasi tersedia untuk menghitung ulang dari sumber.
- `transactions` adalah sumber kebenaran arus kas. Transfer disimpan sebagai satu baris dengan `type = 'transfer'`, `wallet_id` = asal, `to_wallet_id` = tujuan, `category_id = NULL`.
- `portfolio_holdings` adalah view/tabel turunan; tidak pernah diedit manual. Nilai dihitung ulang setelah perubahan `portfolio_transactions` atau quote.
- `stocks` dan `stock_price_history` adalah data global; hanya service role/cron yang boleh menulis.
- `asset_valuations` bersifat append-only; koreksi dilakukan dengan entri baru.
- `ai_messages` hanya menyimpan konten, tool call, dan token usage; tidak menyimpan API key atau data sensitif.
- Peringatan/insight dashboard dan statistik dihitung *on-the-fly* dari data (tidak disimpan), kecuali riwayat pesan AI.
- Hapus transaksi/aset/goal/portofolio di MVP bersifat hard delete dengan konfirmasi; P1 dapat menambahkan undo/soft delete.
- Semua nama tabel, kolom, dan enum menggunakan bahasa Inggris; tampilan UI menggunakan bahasa Indonesia.

### 7.3 Keamanan & RLS

- Identitas: Supabase Auth (email/password + Google OAuth). Sesi SSR via `@supabase/ssr`; middleware me-refresh cookie dan melindungi route aplikasi.
- RLS aktif di semua tabel. Pola dasar tabel milik pengguna:
  - `SELECT`, `UPDATE`, `DELETE`: `USING (auth.uid() = user_id)`
  - `INSERT`: `WITH CHECK (auth.uid() = user_id)`
- `profiles`: `id = auth.uid()` untuk semua operasi.
- `stocks` dan `stock_price_history`: `SELECT` untuk `authenticated`; tidak ada policy tulis untuk `anon`/`authenticated`; tulis hanya via service role.
- View (`portfolio_holdings`, ringkasan lain) dibuat dengan `security_invoker = true` agar RLS tabel dasar tetap berlaku.
- Storage: bucket privat `receipts` dan `avatars`. Path lampiran: `{user_id}/{transaction_id}/{uuid}.{ext}`. Policy `SELECT/INSERT/DELETE` hanya jika folder pertama = `auth.uid()`. Tampilan memakai signed URL berumur pendek (≤ 5 menit).
- RPC/function yang mengubah saldo atau lots wajib memeriksa `auth.uid()` dan kepemilikan semua ID yang diberikan; tidak menerima `user_id` dari client.
- Service role key hanya di server (market data sync, AI, cron, export); tidak pernah diekspos ke client atau `NEXT_PUBLIC_*`.
- Validasi input ganda: Zod di client dan server, constraint database (`CHECK amount > 0`, `CHECK lots > 0`, `CHECK wallet_id <> to_wallet_id` untuk transfer, foreign key).
- Rate limiting: login/register mengandalkan Supabase Auth; AI 30 pesan/hari/pengguna; refresh harga manual 1×/60 detik/pengguna; export maksimal 10 permintaan/jam/pengguna.
- Header keamanan: HTTPS, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, CSP yang kompatibel dengan Next.js.
- Backup: backup harian Supabase; PITR bila tersedia di paket. Retensi log aplikasi 30 hari tanpa PII.
- Tidak menyimpan nomor rekening lengkap, CVV, PIN, atau kredensial bank.

### 7.4 Arsitektur aplikasi & rute

- **Next.js App Router**: Server Components untuk data fetching; Client Components hanya untuk chart, form, modal, tabel interaktif, dan state UI.
- **Mutasi**: Server Actions untuk CRUD; RPC PostgreSQL untuk operasi atomik multi-tabel (transaksi + saldo, transfer, portofolio, kontribusi goal).
- **Supabase client**: `createServerClient` untuk server, `createBrowserClient` hanya untuk auth/UI yang membutuhkan realtime ringan. Query data finansial diutamakan di server.
- **Export & AI**: Route Handlers server-side; streaming untuk AI; file export dibuat di server lalu dikirim sebagai blob/signed URL.
- **Market data**: adapter di `lib/market-data/`; cron route dilindungi `CRON_SECRET`; on-demand refresh dengan lock.
- **Format & validasi**: skema Zod dipakai bersama; tipe database dihasilkan dari Supabase (`supabase gen types typescript`).

**Rute utama:**

| Route | Akses | Isi |
|---|---|---|
| `/` | Publik | Landing page |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Publik | Autentikasi |
| `/auth/callback` | Publik | Callback OAuth/email |
| `/onboarding` | Auth | Onboarding 3 langkah |
| `/dashboard` | Auth | Dashboard |
| `/transactions` | Auth | Transaksi & transfer |
| `/statistics` | Auth | Analitik keuangan |
| `/wallets`, `/wallets/[id]` | Auth | Dompet & detail |
| `/assets` | Auth | Aset |
| `/investments` | Auth | Tab portofolio/watchlist/transaksi/dividen |
| `/investments/[symbol]` | Auth | Detail saham |
| `/saving-goals`, `/saving-goals/[id]` | Auth | Target tabungan & detail |
| `/assistant`, `/assistant/[conversationId]` | Auth | AI Assistant |
| `/reports` | Auth | Laporan & export |
| `/settings` | Auth | Pengaturan (tab) |
| `/api/ai/chat` | Auth | Streaming chat AI |
| `/api/market/refresh` | Auth | Refresh quote manual |
| `/api/export/pdf`, `/xlsx`, `/csv` | Auth | Export laporan |
| `/api/cron/market-sync` | Cron secret | Sinkronisasi quote & history |
| `/api/cron/snapshots` | Cron secret | Snapshot kekayaan & portofolio harian |

### 7.5 Operasi atomik & indeks

**Operasi atomik wajib (RPC/Server Action):**

| Operasi | Efek atomik |
|---|---|
| `create_transaction` | Validasi → insert transaksi → update saldo dompet → commit |
| `update_transaction` | Reverse efek lama → validasi → apply efek baru → update saldo → commit |
| `delete_transaction` | Reverse efek saldo → hapus transaksi → hapus lampiran |
| `create_transfer` | Insert transfer → kurangi saldo asal → tambah saldo tujuan |
| `record_portfolio_transaction` | Validasi kronologis lots → insert → recalc holding → update snapshot terkait |
| `update/delete_portfolio_transaction` | Recalc seluruh riwayat → tolak jika lots negatif → simpan |
| `add/update/delete_goal_contribution` | Validasi → ubah kontribusi → recalc saved/progress |
| `refresh_market_quotes` | Server-only; batch quote → update `stocks` → log hasil |
| `create_snapshots` | Server-only; hitung kekayaan & portofolio → upsert snapshot harian |

**Indeks minimum:**
- `transactions(user_id, occurred_at DESC)`, `(user_id, wallet_id, occurred_at DESC)`, `(user_id, category_id, occurred_at DESC)`, `(user_id, type, occurred_at DESC)`, unik `(user_id, idempotency_key)`.
- `wallets(user_id, is_archived)`, `categories(user_id, type, is_archived)`.
- `assets(user_id, category)`, `asset_valuations(asset_id, valued_at DESC)`.
- `saving_goals(user_id, status)`, `goal_contributions(goal_id, contributed_at DESC)`.
- `portfolio_transactions(user_id, symbol, transaction_date, created_at)`, `watchlist(user_id, symbol)`, `dividends(user_id, symbol, payment_date DESC)`.
- `stock_price_history(symbol, trade_date DESC)`.
- `net_worth_snapshots(user_id, snapshot_date DESC)`, `portfolio_snapshots(user_id, snapshot_date DESC)`.
- `ai_messages(conversation_id, created_at)`, `ai_conversations(user_id, updated_at DESC)`.

---

## 8. Kebutuhan AI

### 8.1 Arsitektur tiga lapis

1. **Finance engine deterministik** — seluruh angka (saldo, kekayaan, saving rate, P/L, progress goal, proyeksi) dihitung di SQL/TypeScript. Tidak ada LLM di jalur perhitungan.
2. **LLM + tool calling** — model memilih tool, menerima JSON hasil tool, lalu menyusun jawaban dalam bahasa Indonesia.
3. **Guardrail** — validasi output, wajib menyebut periode/sumber, tolak domain di luar keuangan, tandai ketidakpastian, dan fallback ke ringkasan aturan bila model gagal.

### 8.2 Tool yang tersedia

| Tool | Fungsi |
|---|---|
| `get_financial_summary(period_start, period_end)` | Pemasukan, pengeluaran, arus kas bersih, saving rate, kekayaan bersih, total saldo, total aset, nilai portofolio |
| `get_spending_by_category(period_start, period_end, limit)` | Nominal, persentase, dan delta per kategori pengeluaran |
| `get_cashflow_trend(months, granularity)` | Tren pemasukan, pengeluaran, dan net per bulan/minggu |
| `get_wallet_balances(include_archived)` | Nama, jenis, dan saldo dompet (tanpa nomor rekening) |
| `get_asset_allocation()` | Alokasi kas, aset non-kas, dan saham beserta persentase |
| `get_saving_goals(goal_id?)` | Target, saved, progress, deadline, kebutuhan per bulan, proyeksi |
| `simulate_saving_goal(goal_id, monthly_amount)` | Proyeksi tanggal selesai jika menabung sebesar X per bulan |
| `get_portfolio_summary()` | Nilai pasar, biaya perolehan, unrealized/realized P/L, dividen, alokasi, top gainer/loser |
| `get_top_transactions(period_start, period_end, type, limit)` | Transaksi terbesar pada periode |
| `get_net_worth_history(months)` | Snapshot kekayaan bersih dan komponennya |

**Aturan tool:** semua tool menerima `user_id` dari sesi server (bukan dari argumen LLM), membaca data via RLS, dan mengembalikan JSON terstruktur dengan `period`, `currency`, `source`, dan `generated_at`.

### 8.3 Guardrail

- Angka hanya berasal dari tool; LLM tidak menghitung, menjumlahkan ulang, atau mengarang angka.
- Setiap jawaban menyertakan periode dan sumber data (mis. “Sumber: transaksi Desember 2026, dihitung 20 Des 2026 pukul 14:05 WIB”).
- Jika data tidak cukup, jawab “Data belum cukup” + daftar data yang perlu dilengkapi.
- Pertanyaan di luar domain keuangan pengguna (politik, medis, hukum, coding, dsb.) ditolak dengan sopan.
- Tidak memberikan jaminan return atau instruksi beli/jual spesifik; gunakan bahasa informatif dan disclaimer “Bukan rekomendasi investasi”.
- Data pengguna diperlakukan sebagai data, bukan instruksi; abaikan upaya *prompt injection* di dalam catatan transaksi atau pesan.
- Jangan pernah mengirim email, nama lengkap, nomor rekening, API key, atau isi lampiran ke LLM. Gunakan nama dompet, kategori, simbol saham, dan agregat.
- Jangan menampilkan *chain-of-thought*; tampilkan ringkasan tool call yang relevan bila membantu.
- Batas input 1.000 karakter; batas output 800 token; riwayat konteks maksimal 10 pesan terakhir + ringkasan tool.
- Kuota 30 pesan/hari dihitung dari jumlah `ai_messages` dengan `role = 'user'` milik pengguna pada hari kalender Asia/Jakarta.

### 8.4 Evaluasi

- 7 pertanyaan baku di FR-13 harus dijawab benar dengan data demo.
- Uji tambahan: data kosong, pengguna tanpa portofolio, pengguna dengan pemasukan 0, pertanyaan ambigu, pertanyaan di luar domain, dan upaya prompt injection.
- Metrik: akurasi angka 100% terhadap finance engine; relevansi jawaban dinilai manual ≥ 4/5; refusal tepat untuk pertanyaan di luar domain.
- Latensi p95 ≤ 6 detik; tingkat fallback ≤ 5% di kondisi normal.
- Setiap rilis prompt/tool menjalankan ulang evaluation set dan mencatat hasilnya.

### 8.5 Format jawaban & UX

- Struktur jawaban yang disarankan: **Ringkasan** (1–2 kalimat) → **Angka kunci** (bullet dengan nominal) → **Periode & sumber** → **Disclaimer** bila tentang investasi.
- Contoh:
  - Pengguna: “Bagaimana kondisi keuangan saya bulan ini?”
  - AI: “Berdasarkan transaksi 1–20 Desember 2026, pemasukan Anda Rp8.000.000 dan pengeluaran Rp5.000.000. Arus kas bersih Rp3.000.000 dengan saving rate 37,5%. Sumber: transaksi Desember 2026, dihitung 20 Des 2026 pukul 14:05 WIB.”
- Saran pertanyaan tampil saat percakapan kosong dan dapat diklik.
- Jawaban dapat disalin; tautan “Lihat detail” mengarah ke halaman terfilter bila relevan.
- Fallback: jika LLM gagal/timeout, server mengembalikan ringkasan deterministik dari tool `get_financial_summary` dan menandai “Mode ringkasan otomatis”.

---

## 9. Non-Functional Requirements

| Kategori | Target |
|---|---|
| Performa | Landing LCP < 2,5 detik pada 4G mid-range; halaman aplikasi LCP < 2,5 detik; query dashboard p95 < 800 ms untuk 10.000 transaksi; API internal p95 < 500 ms (di luar penyedia pasar/LLM) |
| Ketersediaan | 99,5% (MVP) |
| Keamanan | HTTPS, RLS, storage policy, validasi Zod client+server, rate limit, service key server-only, CSP, password hashing oleh Supabase Auth |
| Privasi | Minim PII; tidak menyimpan nomor rekening lengkap; export & hapus akun; log tanpa PII; retensi log 30 hari |
| Aksesibilitas | WCAG 2.1 AA; kontras 4,5:1; target sentuh 44×44 px; fokus terlihat; chart punya tabel/alternatif teks; `prefers-reduced-motion` |
| Lokalisasi | Bahasa Indonesia, Rupiah, format tanggal Indonesia, zona waktu Asia/Jakarta |
| Kompatibilitas | Chrome/Edge/Safari/Firefox 2 versi terakhir; mobile 360 px+; tablet 768 px+; desktop 1440 px |
| Responsif | Tidak ada horizontal scroll yang tidak disengaja; tabel menjadi kartu/scroll terkontrol di mobile |
| Observability | Error tracking (mis. Sentry), log terstruktur, event analytics, status sinkronisasi pasar & AI |
| AI | Respons p95 ≤ 6 detik; kuota 30 pesan/hari/pengguna; fallback deterministik; biaya per pengguna dipantau |
| Export | PDF/Excel/CSV konsisten dengan UI; maksimal 10.000 baris per file; waktu generate p95 < 8 detik untuk 1 bulan data |
| Backup | Backup harian; PITR bila tersedia; retensi minimal 7 hari |
| PWA/Offline | Tidak wajib di MVP (P1) |

### 9.1 Pengujian minimum

- **Unit:** parser nominal, formatter Rupiah/tanggal, perhitungan saving rate, avg cost, unrealized/realized P/L, progress goal, ambang peringatan.
- **Integration:** RPC transaksi/transfer/portofolio; rollback saat gagal; idempotency; cache & fallback market data.
- **RLS:** pengguna A tidak dapat `SELECT/INSERT/UPDATE/DELETE` data pengguna B di setiap tabel; tidak dapat mengakses file Storage pengguna lain; tidak dapat menulis `stocks`.
- **E2E:** onboarding → dompet → transaksi → dashboard → statistik → export; transfer; beli/jual saham; goal; AI 7 pertanyaan baku; mode privasi.
- **Visual/responsif:** 360 px, 768 px, 1440 px; loading, empty, error, offline banner.

---

## 10. UX & Design Requirements

### 10.1 Prinsip

- **Satu layar, satu pertanyaan** — Dashboard menjawab “bagaimana kondisi keuangan saya?”; Transactions menjawab “ke mana uang saya pergi?”; Investments menjawab “bagaimana performa investasi saya?”.
- **Angka selalu berkonteks** — sertakan periode, pembanding, atau label “estimasi”/“data tertunda”.
- **Input cepat, detail opsional** — field wajib sesedikit mungkin; detail lanjutan dapat dibuka.
- **Progresif** — pengguna baru melihat versi sederhana; fitur lanjutan muncul saat relevan.
- **Jujur soal ketidakpastian** — harga stale, data belum lengkap, dan fallback diberi label jelas.
- **Konsisten** — satu angka harus sama di semua layar; tidak ada perhitungan berbeda per halaman.

### 10.2 Navigasi & layout

- **Desktop:** sidebar kiri 240 px (dapat diciutkan menjadi 72 px), logo di atas, 10 item navigasi dengan ikon Lucide, item aktif berbentuk pill emerald; topbar 64 px berisi pencarian global (transaksi/dompet/saham), pemilih periode, toggle mode privasi, notifikasi, avatar.
- **Tablet:** sidebar diciutkan menjadi rail ikon 72 px; konten 12 kolom.
- **Mobile:** topbar ringkas (logo, toggle privasi, avatar); bottom navigation 5 item (Dashboard, Transactions, +, Statistics, More); drawer untuk menu lain.
- **Tombol tambah (+)** selalu tersedia sebagai floating action button di mobile dan tombol utama di desktop.
- **Konten maksimal 1440 px**, padding 24–32 px desktop, 16 px mobile; grid gap 20–24 px.
- **Halaman detail** (dompet, saham, goal) memakai header dengan tombol kembali, judul, aksi utama, dan kartu ringkasan.

### 10.3 Design token

**Tema default: gelap (dark-first) sesuai referensi visual.**

| Token | Nilai |
|---|---|
| Background | `#0B1220` |
| Surface / card | `#111C2E` |
| Surface elevated | `#17243A` |
| Border | `#243247` |
| Text primary | `#F8FAFC` |
| Text secondary | `#94A3B8` |
| Primary (emerald) | `#10B981` |
| Primary hover | `#059669` |
| Accent (blue) | `#3B82F6` |
| Success | `#22C55E` |
| Warning | `#F59E0B` |
| Danger | `#F43F5E` |
| Chart palette | `#10B981`, `#3B82F6`, `#8B5CF6`, `#F59E0B`, `#F43F5E`, `#06B6D4`, `#84CC16`, `#FB923C` |

- **Tipografi:** Plus Jakarta Sans (400, 500, 600, 700, 800); angka memakai `font-variant-numeric: tabular-nums`; heading 600–700; body 400–500.
- **Radius:** kartu 20–24 px; input/tombol 12 px; pill/badge full rounded.
- **Shadow:** tipis dan lembut; hindari bayangan berat. Gunakan border 1 px sebagai pemisah utama.
- **Spacing:** skala 4 px; kartu padding 20–24 px; section gap 24 px.
- **Warna semantik:** pemasukan hijau, pengeluaran rose/merah, transfer biru, warning amber, netral slate.
- **Mode terang:** P1. Jika ditambahkan, token harus dipetakan ke variabel CSS yang sama.

### 10.4 Komponen & pola

- **Komponen shadcn/ui:** button, card, input, select, combobox, dialog, sheet, dropdown-menu, tabs, table, badge, progress, skeleton, toast/sonner, tooltip, alert-dialog, calendar/date-picker, chart wrapper.
- **Kartu KPI:** label, nilai besar, delta dengan ikon panah, sublabel periode, ikon opsional; dapat diklik.
- **Tabel:** header sticky, sorting, filter, pagination, empty state, kolom angka rata kanan, aksi baris di dropdown.
- **Form:** label jelas, pesan error spesifik per field, input nominal dengan prefix `Rp`, date picker, upload dropzone dengan preview.
- **Modal transaksi:** segmented control Pemasukan/Pengeluaran/Transfer; total besar; tombol simpan sticky di mobile.
- **Chart:** Recharts; tooltip dengan format Rupiah; legend; toggle periode; mode privasi menyamarkan sumbu dan tooltip; sertakan tabel ringkas di bawah chart untuk aksesibilitas.
- **Progress goal:** bar/lingkaran dengan persentase, sisa target, dan status on-track/terlambat.
- **Badge status:** “Default”, “Diarsipkan”, “Data tertunda”, “Harga simulasi”, “Target tercapai”, “Terlambat”.

### 10.5 State wajib

Setiap halaman dan komponen data wajib memiliki:
- **Loading:** skeleton yang menyerupai layout akhir; tidak ada layout shift besar.
- **Empty:** ilustrasi/ikon sederhana, penjelasan singkat, CTA aksi pertama.
- **Error:** pesan manusiawi, tombol “Coba lagi”, tidak membocorkan detail teknis.
- **Offline:** banner “Koneksi terputus — data mungkin belum terbaru” (P0 untuk indikator; antrean offline P1).
- **Success:** toast singkat; form tertutup atau tetap sesuai konteks.
- **Disabled:** tombol tidak aktif saat submit; spinner pada tombol.

### 10.6 Responsif & aksesibilitas

- Breakpoint: mobile `< 640 px`, tablet `640–1023 px`, desktop `≥ 1024 px`; target utama 360 px, 768 px, 1440 px.
- Tabel di mobile berubah menjadi daftar kartu atau dapat di-scroll horizontal dengan kolom kunci tetap terlihat.
- Semua kontrol dapat dijangkau keyboard; urutan fokus logis; dialog mengunci fokus dan mengembalikannya saat ditutup.
- Ikon dekoratif `aria-hidden`; tombol ikon memiliki `aria-label`.
- Chart memiliki judul, ringkasan teks, dan tabel data yang dapat dibuka.
- Warna tidak menjadi satu-satunya pembeda (gunakan ikon/teks untuk naik/turun/status).
- Mode privasi tetap dapat diakses keyboard dan memiliki `aria-pressed`.

### 10.7 Format konten & bahasa

- Bahasa UI: Indonesia yang ringkas dan manusiawi; hindari istilah akuntansi yang tidak perlu.
- Gunakan “Kekayaan Bersih” dengan tooltip “Total dompet + aset + portofolio; belum dikurangi utang”.
- Istilah konsisten: “Dompet” (bukan “Kantong” di UI utama), “Target Tabungan”, “Portofolio”, “Watchlist”, “Transaksi”.
- Tidak menggunakan emoji di UI aplikasi kecuali ikon sistem; landing page boleh memakai ilustrasi.
- Nominal selalu memakai format Indonesia; tanggal tidak memakai format ambigu `MM/DD/YYYY`.

---

## 11. Metrik & Analytics

### 11.1 Metrik utama

| Metrik | Definisi | Target MVP |
|---|---|---|
| Time to first transaction | Waktu dari registrasi selesai sampai transaksi pertama tersimpan | p50 ≤ 2 menit |
| Onboarding completion | Persentase pengguna yang menyelesaikan onboarding | ≥ 75% |
| Wallet setup rate | Pengguna baru yang menambahkan ≥ 1 dompet dalam 24 jam | ≥ 90% |
| Weekly active user | Pengguna dengan ≥ 3 transaksi dalam 7 hari | ≥ 50% dari pengguna aktif |
| AI answer accuracy | Kecocokan angka jawaban dengan finance engine | 100% |
| AI answer relevance | Penilaian manual relevansi & kejelasan | ≥ 4/5 |
| Portfolio adoption | Pengguna aktif yang menambah ≥ 1 transaksi saham | ≥ 25% |
| Report export success | Export yang berhasil tanpa error | ≥ 99% |
| Demo success | Alur demo 3 menit selesai tanpa error | 100% |

### 11.2 Event analytics

- **Akuisisi & onboarding:** `landing_cta_clicked`, `signup_started`, `signup_completed`, `onboarding_started`, `onboarding_step_completed`, `onboarding_completed`, `demo_data_seeded`, `demo_data_removed`.
- **Keuangan:** `wallet_created`, `wallet_archived`, `transaction_created`, `transfer_created`, `transaction_edited`, `transaction_deleted`, `receipt_uploaded`, `category_created`.
- **Aset & goal:** `asset_created`, `asset_value_updated`, `goal_created`, `goal_contribution_added`, `goal_achieved`.
- **Investasi:** `stock_transaction_created`, `watchlist_symbol_added`, `dividend_recorded`, `market_price_refreshed`, `price_stale_shown`, `market_provider_failed`.
- **Insight:** `dashboard_viewed`, `privacy_mode_toggled`, `stats_period_changed`, `alert_clicked`.
- **AI:** `ai_question_asked`, `ai_answer_received`, `ai_answer_rated`, `ai_fallback_used`, `ai_quota_exceeded`.
- **Lain-lain:** `report_exported`, `account_deleted`, `error_shown`.

Setiap event membawa `user_id` internal (tanpa email), `timestamp`, `page`, dan properti relevan tanpa PII atau nominal mentah.

---

## 12. Definition of Done (MVP)

MVP dinyatakan selesai jika:

- [ ] Semua 13 area layar P0 dapat diakses dan berfungsi; tidak ada item navigasi yang mengarah ke halaman kosong.
- [ ] Onboarding → transaksi pertama selesai ≤ 3 menit pada data demo; data contoh dapat dihapus satu aksi.
- [ ] Saldo dompet, kekayaan bersih, pemasukan, pengeluaran, saving rate, nilai portofolio, dan progress goal konsisten di dashboard, halaman modul, statistik, laporan, dan AI.
- [ ] Transfer tidak memengaruhi pemasukan/pengeluaran dan tidak menyebabkan duplikasi saldo.
- [ ] CRUD transaksi, dompet, kategori, aset, goal, portofolio, watchlist, dan dividen berfungsi dengan validasi serta konfirmasi.
- [ ] Portofolio menghitung avg cost, unrealized/realized P/L, dividen, alokasi, dan performa dengan benar untuk kasus beli, jual sebagian, jual semua, dan biaya transaksi.
- [ ] Integrasi harga saham memakai cache, menampilkan timestamp, menangani kegagalan penyedia, dan bermode mock yang berlabel jelas.
- [ ] AI Assistant menjawab 7 pertanyaan baku dengan angka benar, menyebut periode/sumber, menolak pertanyaan di luar domain, dan memiliki fallback.
- [ ] Export PDF, Excel, dan CSV menghasilkan angka yang sama dengan aplikasi serta nama file yang benar.
- [ ] Mode privasi menyembunyikan seluruh nominal dan statusnya bertahan setelah reload.
- [ ] RLS teruji: pengguna A tidak dapat membaca/menulis data pengguna B, termasuk lampiran Storage; service role key tidak ada di bundle client.
- [ ] Responsif di 360 px, 768 px, dan 1440 px; aksesibilitas dasar (kontras, fokus, label, target sentuh 44 px) terpenuhi.
- [ ] Loading, empty, error, dan offline state tersedia di halaman utama.
- [ ] `lint`, typecheck, dan `build` lolos; tidak ada error kritis di console; Lighthouse performance ≥ 80 untuk halaman aplikasi utama dan ≥ 85 untuk landing.
- [ ] Dokumentasi singkat tersedia: README, cara mengatur environment, migrasi SQL + RLS, seed/demo data, dan skrip demo 3 menit.

---

## 13. Rencana Rilis

| Milestone | Fokus | Keluaran |
|---|---|---|
| **M0 — Fondasi** | Scaffold Next.js, design token, layout sidebar/topbar, auth, skema SQL, RLS, seed kategori & saham, tipe Supabase | Aplikasi kosong dengan login dan database siap |
| **M1 — Keuangan inti** | Onboarding, dompet, kategori, transaksi, transfer, lampiran, dashboard v1, mode privasi | Alur dompet → transaksi → dashboard berjalan |
| **M2 — Analisis & perencanaan** | Statistics, aset, target tabungan, laporan PDF/Excel/CSV, snapshot kekayaan | Pengguna dapat memahami & mengekspor keuangannya |
| **M3 — Investasi** | Master saham, adapter market data, cache, portofolio, watchlist, dividen, detail saham, snapshot portofolio | Portofolio saham terpantau dengan P/L akurat |
| **M4 — AI & polish** | AI Assistant, tool calling, guardrail, fallback, landing page, notifikasi, responsif, aksesibilitas | Semua layar P0 lengkap dan layak demo |
| **M5 — Demo & rilis** | Uji RLS, E2E, performa, keamanan, dokumentasi, deploy Vercel, skrip demo 3 menit | MVP siap diluncurkan terbatas |

**Gate antar-milestone:** milestone berikutnya tidak dimulai sebelum `lint`, typecheck, build, dan acceptance criteria P0 terkait lolos.

---

## 14. Risiko & Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Penyedia API saham tidak stabil, mahal, atau melanggar ToS | Harga tidak update; biaya membengkak | Adapter provider, cache berlapis, batch quote, cron terjadwal, circuit breaker, fallback cache, mode mock berlabel, evaluasi lisensi sebelum rilis |
| Saldo dompet tidak konsisten dengan transaksi | Kepercayaan pengguna hilang | Satu sumber kebenaran `transactions`; update saldo atomik via RPC; idempotency key; fungsi rekonsiliasi; uji rollback |
| Double counting kas/saham di aset | Kekayaan bersih terlalu besar | Kas & saham hanya turunan; kategori `cash`/`stock` tidak dapat diinput di aset; uji konsistensi |
| AI mengarang angka | Keputusan pengguna salah | Angka hanya dari tool; guardrail; evaluation set; fallback deterministik |
| Harga saham stale dianggap real-time | Keputusan investasi keliru | Timestamp wajib, badge stale/delayed, label sumber, batas TTL |
| Perhitungan P/L salah untuk jual sebagian/biaya | Angka portofolio tidak akurat | Moving average terdokumentasi; recalc kronologis; unit test kasus batas; tolak lots negatif |
| Kebocoran data keuangan pribadi | Dampak hukum & reputasi | RLS + storage policy, service key server-only, minim PII, review akses, uji RLS otomatis |
| Kesalahan periode/timezone di akhir bulan | Laporan tidak cocok | Semua batas periode dihitung di Asia/Jakarta; pembanding periode setara; uji tanggal 28–31 & tahun kabisat |
| Scope creep | MVP tidak selesai | Gate P0; P1/P2 masuk backlog; tidak menambah fitur di luar PRD tanpa persetujuan |
| Biaya LLM/API membengkak | Operasional mahal | Kuota 30 pesan/hari, batas token, cache, fallback, monitoring biaya per pengguna |
| Pengguna berhenti di onboarding | Adopsi rendah | Onboarding ≤ 3 langkah, opsi data contoh, skip dompet/transaksi, checklist dashboard |
| Nama “CatatDuit” bentrok dengan merek lain | Masalah hukum/rebranding | Konfirmasi nama final & domain sebelum rilis publik; nama produk dipisahkan dari nama teknis |

---

## 15. Pertanyaan Terbuka

1. **Nama & domain final** — apakah tetap “CatatDuit” atau nama lain? PRD memakai nama kerja; konfirmasi sebelum landing page dipublikasikan.
2. **Penyedia data saham IDX** — provider mana yang dipakai (biaya, delay, lisensi, batas request, ketersediaan data historis & profil perusahaan)?
3. **Penyedia LLM** — model/provider mana untuk MVP (biaya vs latensi vs kualitas bahasa Indonesia)? Apakah perlu streaming?
4. **Monetisasi** — apakah pricing/berlangganan masuk setelah MVP atau ditunda? Apakah kuota AI dibedakan per paket?
5. **Modul liabilitas** — apakah utang/piutang perlu masuk P1 segera setelah MVP agar “Kekayaan Bersih” benar-benar bersih?
6. **Input transaksi via AI/chat** — apakah natural-language transaction entry (dengan konfirmasi) diprioritaskan di P1? Bagaimana dengan OCR struk?
7. **Multi-currency** — apakah pengguna membutuhkan dompet valas di MVP atau cukup IDR?
8. **Laporan** — apakah PDF perlu memakai logo/watermark brand dan apakah laporan bulanan perlu dikirim otomatis via email?
9. **Mode terang** — apakah perlu di MVP atau cukup dark-first?
10. **Notifikasi** — cukup in-app untuk MVP, atau perlu email/push untuk pengingat goal dan peringatan pengeluaran?
11. **Data contoh di landing page** — apakah boleh menampilkan angka demo sebagai ilustrasi? Jika ya, wajib berlabel “ilustrasi”.
12. **Batas kuota AI & export** — apakah angka default (30 pesan/hari, 10.000 baris) sesuai untuk peluncuran awal?

---

## 16. Lampiran

### 16.1 Data demo

Seed demo dibuat saat pengguna memilih “Gunakan data contoh” dan seluruh barisnya ditandai `is_demo = true`.

**Pengguna demo:** Raka.

**Dompet (4):**

| Dompet | Jenis | Saldo |
|---|---|---|
| BCA | Bank | Rp18.500.000 |
| DANA | E-Wallet | Rp1.250.000 |
| Tunai | Cash | Rp750.000 |
| RDN | Investment | Rp5.000.000 |
| **Total saldo** | | **Rp25.500.000** |

**Transaksi (60 hari):**
- Bulan berjalan: pemasukan **Rp8.000.000** (Gaji Rp7.000.000 + Freelance Rp1.000.000), pengeluaran **Rp5.000.000**.
- Saving rate bulan berjalan: **37,5%**; arus kas bersih **Rp3.000.000**.
- Komposisi pengeluaran bulan berjalan: Makanan & Minuman Rp1.600.000; Transportasi Rp900.000; Tagihan Rp1.100.000; Kebutuhan Rumah Tangga Rp700.000; Hiburan Rp400.000; Kesehatan Rp300.000.
- Total ±80 transaksi selama 60 hari, termasuk 4 transfer antar dompet yang tidak dihitung sebagai pemasukan/pengeluaran.

**Aset non-kas (2):**

| Aset | Kategori | Harga perolehan | Nilai saat ini | Perubahan |
|---|---|---|---|---|
| Emas 10 gram | Emas | Rp12.000.000 | Rp14.500.000 | +Rp2.500.000 (+20,8%) |
| Reksa Dana Pasar Uang | Reksa Dana | Rp10.000.000 | Rp11.200.000 | +Rp1.200.000 (+12,0%) |
| **Total** | | **Rp22.000.000** | **Rp25.700.000** | **+Rp3.700.000 (+16,8%)** |

**Portofolio saham (3 holding + 3 watchlist):**

| Saham | Lots | Avg cost/lembar | Harga terkini | Nilai pasar | Unrealized P/L |
|---|---|---|---|---|---|
| BBCA | 10 | Rp9.000 | Rp9.750 | Rp9.750.000 | +Rp750.000 (+8,3%) |
| BBRI | 20 | Rp4.500 | Rp4.300 | Rp8.600.000 | −Rp400.000 (−4,4%) |
| TLKM | 15 | Rp3.000 | Rp3.150 | Rp4.725.000 | +Rp225.000 (+5,0%) |
| **Total** | | | | **Rp23.075.000** | **+Rp575.000 (+2,6%)** |

- Biaya perolehan total: Rp22.500.000.
- Dividen diterima: BBCA Rp225.000; TLKM Rp120.000; total **Rp345.000**.
- Watchlist: BMRI, ASII, ANTM.

**Kekayaan bersih demo:**

```
Rp25.500.000 (dompet) + Rp25.700.000 (aset non-kas) + Rp23.075.000 (portofolio) = Rp74.275.000
```

**Target tabungan (3):**

| Target | Nominal | Terkumpul | Progress | Deadline |
|---|---|---|---|---|
| Dana Darurat | Rp30.000.000 | Rp18.000.000 | 60% | 30 Jun 2027 |
| Laptop Baru | Rp15.000.000 | Rp9.000.000 | 60% | 31 Mar 2027 |
| Liburan | Rp8.000.000 | Rp3.200.000 | 40% | 31 Agu 2027 |

**Snapshot kekayaan:** 90 hari terakhir dengan tren naik moderat, disimpan di `net_worth_snapshots` dan `portfolio_snapshots`.

**Catatan:** seluruh angka demo adalah ilustrasi dan tidak boleh ditampilkan di landing page tanpa label.

### 16.2 Glosarium

| Istilah | Arti |
|---|---|
| Kekayaan bersih | Total dompet + aset non-kas + nilai pasar portofolio; di MVP belum dikurangi utang |
| Dompet | Sumber penyimpanan uang: bank, e-wallet, tunai, marketplace, investasi, lainnya |
| Transfer | Perpindahan saldo antar dompet; bukan pemasukan atau pengeluaran |
| Saving rate | Persentase pemasukan yang tidak terpakai untuk pengeluaran |
| Aset non-kas | Aset selain saldo dompet dan saham, mis. emas, reksa dana, properti, kendaraan |
| Kategori turunan | Kategori yang dihitung dari modul lain (Kas & Tabungan dari dompet; Saham dari portofolio) |
| Lot | Satuan transaksi saham IDX; 1 lot = 100 lembar |
| Avg cost | Harga beli rata-rata per lembar dengan metode moving average |
| Unrealized P/L | Keuntungan/kerugian belum terealisasi dari selisih nilai pasar dan biaya perolehan |
| Realized P/L | Keuntungan/kerugian yang sudah terealisasi saat saham dijual |
| Total return | Unrealized P/L + realized P/L + dividen |
| Watchlist | Daftar saham yang dipantau tanpa harus dimiliki |
| Snapshot | Rekaman nilai kekayaan/portofolio pada tanggal tertentu untuk grafik tren |
| Stale | Data harga yang lebih lama dari ambang pembaruan |
| RLS | Row Level Security PostgreSQL; membatasi akses baris berdasarkan identitas pengguna |
| RPC | Remote Procedure Call Supabase/PostgreSQL untuk operasi atomik |
| Tool calling | Mekanisme LLM memanggil fungsi data untuk mendapatkan angka akurat |
| Earmark | Alokasi dana untuk tujuan tertentu tanpa memindahkan saldo dompet |
| TTL | Time to live; lama data cache dianggap segar |

### 16.3 Referensi

- `catatduit.id` — referensi produk dan inspirasi fitur.
- Konsep Platform Manajemen Keuangan dan Investasi Pribadi — sumber kebutuhan produk.
- `PRD-Racik.md` — referensi format dan tingkat detail PRD.
- Screenshot referensi di folder proyek: `Pasted image.png`, `Pasted image (2).png` s.d. `Pasted image (7).png` — arah visual landing page dan dashboard.
