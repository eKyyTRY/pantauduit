---
name: catatduit-ui
description: Design system dan pola UI CatatDuit: token gelap navy + emerald, Plus Jakarta Sans, sidebar/topbar/bottom-nav, kartu KPI, tabel, grafik, form transaksi, mode privasi, state lengkap, dan aksesibilitas. Gunakan untuk semua pekerjaan tampilan, komponen, landing page, atau review visual.
---

# CatatDuit UI

Sumber requirement: `PRD-CatatDuit.md` §10 dan `DESIGN.md`.

Arah: **buku besar malam** yang tenang, padat data, dan jujur. Familiar structure (sidebar + topbar + kartu), permukaan khas (navy gelap, emerald untuk uang masuk/aksi, rose untuk uang keluar, biru untuk transfer). Bukan clone mentah `catatduit.id`.

## Design token

Definisikan di `src/app/globals.css` sebagai variabel CSS dan petakan ke Tailwind (`@theme` atau konfigurasi yang dipakai proyek):

| Token | Nilai | Penggunaan |
| --- | --- | --- |
| `--bg` | `#0B1220` | Latar halaman |
| `--surface` | `#111C2E` | Kartu, panel |
| `--surface-2` | `#17243A` | Input, hover, panel terangkat |
| `--line` | `#243247` | Border, pemisah |
| `--ink` | `#F8FAFC` | Teks utama |
| `--muted` | `#94A3B8` | Teks sekunder |
| `--primary` | `#10B981` | Aksi utama, fokus, uang masuk |
| `--primary-hover` | `#059669` | Hover aksi utama |
| `--accent` | `#3B82F6` | Transfer, tautan, seri kedua grafik |
| `--success` | `#22C55E` | Status berhasil |
| `--warning` | `#F59E0B` | Peringatan, data tertunda |
| `--danger` | `#F43F5E` | Uang keluar, error, aksi destruktif |

Aturan warna:

- Jangan memakai warna mentah di komponen; gunakan token (`bg-surface`, `text-ink`, `border-line`, `bg-primary`, `text-danger`, dst.) atau `var(--...)` di CSS.
- Maksimal tiga warna inti (navy, emerald, rose) + satu aksen (biru). Warna kategori grafik memakai palet chart yang ditetapkan, bukan warna acak.
- Kontras teks minimal 4,5:1; jangan teks muted di atas surface-2 tanpa pengecekan.
- Merah/hijau tidak menjadi satu-satunya pembeda; tambahkan ikon panah, tanda `+`/`-`, atau label.
- Tidak ada glassmorphism, glow dekoratif, gradient biru-ungu, atau bayangan di semua kartu.
- Mode terang adalah P1. Jangan mengklaim mendukung mode terang sebelum token dan komponennya benar-benar dibuat.

## Tipografi

- **Plus Jakarta Sans** untuk seluruh UI (400, 500, 600, 700, 800).
- **Minimum 12 px.** Jangan memakai `text-[9px]`, `text-[10px]`, `text-[11px]`, atau `font-size` di bawah 12 px.
- Angka memakai `font-variant-numeric: tabular-nums` (kelas `.tabular`).
- Heading 600-700; body 13-14 px; label form 12 px; metadata 12 px.
- Nominal besar di kartu KPI adalah focal point. Jangan menambah ikon/badge dekoratif di sekitarnya.

## Layout aplikasi

- **Desktop (>= 1024 px):** sidebar kiri 240 px (collapse ke 72 px), topbar 64 px, konten maksimal 1440 px, grid 12 kolom, gap 20-24 px.
- **Tablet (640-1023 px):** sidebar rail ikon 72 px; KPI 2 kolom; chart satu kolom penuh.
- **Mobile (< 640 px):** topbar ringkas; bottom navigation 5 item (Dashboard, Transaksi, tombol tambah, Statistik, More); drawer untuk menu lain; konten satu kolom; padding 16 px.
- **Sidebar:** logo di atas, 10 item navigasi dengan ikon Lucide, item aktif pill emerald dengan teks gelap, nonaktif teks muted. Saat collapse, ikon tetap punya `aria-label` dan tooltip.
- **Topbar:** pencarian global (transaksi/dompet/saham), pemilih periode, toggle mode privasi, notifikasi, avatar. Di mobile, pencarian menjadi ikon yang membuka sheet.
- **Tombol tambah (+):** FAB di mobile, tombol utama di desktop; membuka modal transaksi dengan pilihan Pemasukan/Pengeluaran/Transfer.
- **Detail page:** header dengan tombol kembali, judul, aksi utama, kartu ringkasan, lalu konten.

## Komponen bersama

Wajib ada dan dipakai ulang:

- `AppShell`, `Sidebar`, `Topbar`, `MobileNav`, `PageHeader`.
- `KpiCard`: label, nilai besar, delta dengan ikon, sublabel periode, dapat diklik.
- `Money`: format Rupiah/privasi terpusat; jangan memformat manual di setiap komponen.
- `DataTable`: sorting, filter, pagination, empty state, kolom angka rata kanan, aksi baris; di mobile menjadi kartu atau scroll terkontrol.
- `ModalDialog`, `ConfirmDialog`, `Sheet`, `Toast`, `Skeleton`, `EmptyState`, `ErrorState`.
- `SegmentedControl` (Pemasukan/Pengeluaran/Transfer), `CategoryPicker`, `WalletPicker`, `StockPicker`, `DatePicker`.
- `ProgressBar`/`GoalProgress`, `StatusBadge`, `PrivacyToggle`.
- `ChartCard` (judul berupa pertanyaan, tooltip Rupiah, toggle periode, tabel alternatif).
- `ReceiptUpload` (preview, validasi tipe/ukuran), `AmountInput` (parser nominal).

Jangan membuat komponen duplikat untuk satu layar. Cek `src/components/` sebelum membuat baru. Jangan menata `<button>` atau `<input>` manual jika komponen bersama sudah ada.

## Pola halaman

- **Landing:** navbar publik (Fitur, Cara Kerja, Keamanan, FAQ, Masuk, Mulai Gratis), hero dengan nilai produk dan mockup dashboard asli, enam modul, alur pemakaian, AI Assistant, keamanan, FAQ, CTA, footer. Tanpa testimoni, jumlah pengguna, rating, atau statistik karangan.
- **Dashboard:** sapaan + periode, KPI (Kekayaan Bersih, Total Saldo, Pemasukan, Pengeluaran, Arus Kas + Saving Rate), Dompet Anda, grafik kekayaan, arus kas 6 bulan, komposisi pengeluaran, transaksi terbaru, target, ringkasan portofolio, "Perlu Perhatian".
- **Transactions:** segmented control, ringkasan total sesuai filter, daftar per tanggal, filter sheet di mobile, modal tambah/edit, konfirmasi hapus, preview bukti.
- **Wallets:** grid/daftar dompet, total saldo, badge Default, detail dengan grafik saldo dan riwayat transaksi, transfer.
- **Statistics:** filter periode, ringkasan, tren, kategori, perbandingan bulan, kalender heatmap, tabel bulanan/tahunan, insight.
- **Assets:** total aset, distribusi, kategori turunan Kas & Tabungan dan Saham (read-only), daftar aset non-kas, form tambah/edit, riwayat valuasi.
- **Investments:** tab Portofolio, Watchlist, Riwayat, Dividen; ringkasan P/L; tabel holding; alokasi; grafik performa; detail saham.
- **Saving Goals:** kartu target, progress, sisa, kebutuhan per bulan, proyeksi, riwayat kontribusi, form kontribusi dengan penjelasan earmark.
- **AI Assistant:** sidebar percakapan, pesan streaming, pertanyaan saran, sumber & periode, disclaimer, fallback yang jelas.
- **Reports:** pemilih laporan/periode, pratinjau, tombol export PDF/Excel/CSV, konfirmasi mode privasi.
- **Settings:** tab Profil, Kategori, Preferensi, Keamanan, Integrasi; aksi destruktif dengan konfirmasi.

## Mode privasi

- Toggle di topbar dan Settings; status tersimpan di profil dan dibaca sebelum render agar tidak berkedip.
- Semua nominal menjadi `Rp••••••`: KPI, dompet, transaksi, target, portofolio, notifikasi, sumbu dan tooltip grafik.
- Tetap dapat diakses keyboard, punya `aria-pressed`.
- Export meminta konfirmasi karena file berisi nominal asli.

## State dan feedback

Setiap halaman/form wajib:

- **Loading:** skeleton yang menyerupai layout akhir.
- **Empty:** alasan kosong + satu aksi berikutnya. Contoh: "Belum ada transaksi. Catat pengeluaran pertama."
- **Error:** pesan manusiawi + "Coba lagi"; tidak membocorkan stack trace.
- **Offline:** banner "Koneksi terputus, data mungkin belum terbaru".
- **Success:** toast singkat, data diperbarui.
- **Disabled:** tombol nonaktif saat proses, spinner, cegah klik ganda.
- **Form:** label eksplisit, error per field, `aria-describedby`, validasi inline.

## Aksesibilitas

- WCAG 2.1 AA: kontras 4,5:1, fokus terlihat (`:focus-visible`), navigasi keyboard, skip link.
- Heading semantik berurutan; tombol ikon punya `aria-label`; gambar punya `alt`.
- Dialog dapat ditutup dengan Escape dan mengembalikan fokus ke pemicu.
- Target sentuh >= 44x44 px dengan jarak cukup.
- Chart punya judul, ringkasan teks, dan tabel alternatif.
- `aria-live="polite"` untuk toast dan status sinkronisasi.
- `prefers-reduced-motion: reduce` menghentikan animasi non-esensial.

## Anti-pattern khusus CatatDuit

- Jangan menampilkan kartu KPI dengan angka palsu atau delta tanpa periode pembanding.
- Jangan membuat grafik tanpa pertanyaan yang jelas di judulnya.
- Jangan memakai hijau untuk pengeluaran atau merah untuk pemasukan.
- Jangan menyembunyikan waktu update harga saham.
- Jangan menampilkan "Rp0" untuk data yang belum tersedia; gunakan "Belum ada data" atau "N/A".
- Jangan memakai ikon sparkle/robot untuk AI Assistant; gunakan ikon yang relevan (mis. message-square atau sparkles hanya jika benar-benar mewakili fitur).
- Jangan menaruh pill badge di atas H1 yang mengulang isi headline.
- Jangan memakai emoji sebagai dekorasi di UI.
- Jangan menumpuk kartu di dalam kartu dengan border dan shadow berlapis.

## Checklist review visual

- [ ] Token warna dipakai; tidak ada warna hardcoded baru di luar `globals.css`.
- [ ] Plus Jakarta Sans dimuat; tidak ada teks < 12 px; angka tabular.
- [ ] Tampil baik di 360 px, 768 px, dan 1440 px; tidak ada overflow horizontal.
- [ ] Sidebar/topbar/bottom-nav konsisten; item aktif jelas; item yang belum ada tidak ditampilkan.
- [ ] Loading, empty, error, offline, success state ada.
- [ ] Mode privasi menyembunyikan semua nominal dan tidak berkedip.
- [ ] Harga saham menampilkan timestamp dan label stale/simulasi.
- [ ] Grafik punya pertanyaan di judul dan tabel alternatif.
- [ ] Kontras, fokus, keyboard, dan target sentuh lolos.
- [ ] Tidak ada komponen duplikat; tidak ada klaim atau data palsu.
