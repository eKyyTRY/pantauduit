# CatatDuit Design Direction

Reading this as: dashboard keuangan pribadi dan investasi untuk pekerja muda Indonesia yang melek digital, dengan bahasa visual "buku besar malam" yang tenang, padat data, dan tidak dekoratif, dial **ENERGY 2 / RHYTHM 2 / MOTION 1**.

## Identitas

CatatDuit adalah meja kerja keuangan, bukan panggung promosi. Bahasa visualnya diambil dari buku besar dan aplikasi rekening: permukaan gelap navy, angka yang tegas dan mudah dibandingkan, satu aksen emerald untuk uang masuk dan aksi utama, rose untuk uang keluar, biru untuk transfer.

Referensi `catatduit.id` dan screenshot di folder proyek dipakai sebagai arah, bukan untuk ditiru mentah. CatatDuit harus punya karakter sendiri: lebih rapi, lebih fokus pada keterbacaan angka, dan lebih jujur soal data.

Setiap keputusan visual harus bisa dijelaskan dalam satu baris. Jika alasan satu-satunya adalah "supaya terlihat seperti aplikasi fintech", keputusan itu belum matang.

## Dials

- **ENERGY 2 (Balanced):** hero landing tegas dan jelas, dashboard padat tetapi tidak berisik.
- **RHYTHM 2 (Consistent with breaks):** ritme section konsisten dengan variasi di hero, modul, AI, dan keamanan. Dashboard memakai hierarki yang sama di setiap halaman.
- **MOTION 1 (Hover states and short transitions):** gerakan hanya untuk umpan balik hover, buka/tutup panel, dan transisi state. Tidak ada loop dekoratif, parallax, atau angka yang berputar.

## Palet

Tema default adalah gelap karena identitas "buku besar malam" dan referensi produk. Mode terang direncanakan P1 dan tidak boleh diklaim selesai sebelum benar-benar dibuat.

| Token | Nilai | Penggunaan |
| --- | --- | --- |
| `--bg` | `#0B1220` | Latar halaman |
| `--surface` | `#111C2E` | Kartu dan panel |
| `--surface-2` | `#17243A` | Panel terangkat, input, hover |
| `--line` | `#243247` | Border dan pemisah |
| `--ink` | `#F8FAFC` | Teks utama |
| `--muted` | `#94A3B8` | Teks sekunder |
| `--primary` | `#10B981` | Aksi utama, fokus, uang masuk |
| `--primary-hover` | `#059669` | Hover aksi utama |
| `--accent` | `#3B82F6` | Transfer, tautan, seri kedua grafik |
| `--success` | `#22C55E` | Status berhasil |
| `--warning` | `#F59E0B` | Peringatan, data tertunda |
| `--danger` | `#F43F5E` | Uang keluar, error, aksi destruktif |

Aturan warna:

- Maksimal tiga warna inti (navy, emerald, rose) ditambah satu aksen (biru). Warna grafik lain hanya untuk kategori, bukan dekorasi.
- Jangan memakai warna mentah di komponen. Gunakan token di `globals.css` atau variabel CSS.
- Merah dan hijau tidak boleh menjadi satu-satunya pembeda. Sertakan ikon, tanda plus/minus, atau label.
- Kontras teks minimal 4,5:1 untuk teks normal dan 3:1 untuk teks besar.
- Tidak ada glassmorphism, glow dekoratif, atau gradient biru-ungu.

## Tipografi

- **Plus Jakarta Sans** untuk seluruh UI, dengan alasan keterbacaan bahasa Indonesia dan karakter yang ramah tanpa kehilangan ketegasan.
- Angka memakai `font-variant-numeric: tabular-nums` agar kolom rupiah, persentase, dan lots sejajar.
- Ukuran minimum 12 px. Jangan memakai `text-[9px]`, `text-[10px]`, `text-[11px]`, atau `font-size` di bawah 12 px.
- Hierarki dibangun lewat ukuran, ketebalan, dan warna token. Heading 600-700, body 400-500.
- Nominal besar di kartu KPI adalah focal point. Jangan menambahkan ikon atau badge dekoratif di sekitarnya.

## Bentuk, Elevasi, dan Dosis

- **Radius:** kartu 20-24 px, input/tombol 12 px, pill/badge full rounded. Variasi ini disengaja: kartu terasa seperti panel buku besar, kontrol terasa seperti alat.
- **Border:** 1 px `--line` sebagai pemisah utama. Hindari kartu di dalam kartu di dalam kartu.
- **Shadow:** hanya untuk dialog, sheet, dropdown, dan FAB. Kartu biasa duduk datar di permukaan.
- **Glow:** tidak ada, kecuali focus ring tipis untuk aksesibilitas.
- **Glass:** tidak dipakai.
- **Gradient:** tidak dipakai sebagai latar utama. Jika dipakai untuk menandai hierarki, alasannya harus tertulis.
- **Ikon:** Lucide React, ukuran 16-20 px, dipilih berdasarkan objek nyata (dompet, kartu, grafik, saham, target, laporan). Ikon dekoratif tanpa makna dihapus.

## Layout

- **Desktop (≥ 1024 px):** sidebar kiri 240 px, dapat diciutkan menjadi 72 px; topbar 64 px; konten maksimal 1440 px; grid 12 kolom; gap 20-24 px.
- **Tablet (640-1023 px):** sidebar menjadi rail ikon 72 px; kartu KPI 2 kolom; chart tetap satu kolom penuh.
- **Mobile (< 640 px):** topbar ringkas; bottom navigation 5 item (Dashboard, Transaksi, tombol tambah, Statistik, More); drawer untuk menu lain; konten satu kolom; padding 16 px.
- **Sidebar:** item aktif memakai pill emerald dengan teks gelap dan ikon; item nonaktif memakai teks muted. Saat diciutkan, ikon tetap punya `aria-label`.
- **Topbar:** pencarian global, pemilih periode, toggle mode privasi, notifikasi, avatar. Di mobile, pencarian menjadi tombol ikon yang membuka sheet.
- **Focal point:** setiap layar punya satu elemen paling penting. Dashboard: Kekayaan Bersih. Transaksi: tombol tambah dan daftar. Portofolio: nilai pasar dan P/L. Target: progress.

## Halaman dan Pola

- **Landing:** hero dengan nilai produk dan mockup dashboard asli (bukan skeleton palsu), enam modul, alur pemakaian, AI Assistant, keamanan, FAQ, CTA. Tidak ada testimoni, jumlah pengguna, rating, atau statistik karangan.
- **Dashboard:** KPI, dompet, grafik kekayaan, arus kas, komposisi pengeluaran, transaksi terbaru, target, portofolio, daftar "Perlu Perhatian". Setiap kartu punya pertanyaan yang dijawab.
- **Transactions:** segmented control Pemasukan/Pengeluaran/Transfer, filter, pencarian, daftar per tanggal. Di mobile, filter menjadi sheet.
- **Investments:** tab Portofolio, Watchlist, Riwayat, Dividen. P/L selalu menampilkan Rp dan persen; harga selalu menampilkan waktu update.
- **Saving Goals:** progress, sisa target, kebutuhan per bulan, proyeksi, riwayat kontribusi. Jelaskan bahwa kontribusi adalah earmark dan tidak mengurangi saldo dompet.
- **AI Assistant:** chat dengan pertanyaan saran, jawaban terstruktur, periode dan sumber data, disclaimer investasi. Tampilkan fallback secara jujur.
- **Reports:** pratinjau laporan dan tombol export PDF, Excel, CSV. Mode privasi meminta konfirmasi sebelum export.
- **Settings:** tab Profil, Kategori, Preferensi, Keamanan, Integrasi. API key tidak pernah ditampilkan.

## Mode Privasi

- Toggle di topbar dan Settings. Status tersimpan di profil dan dibaca sebelum render agar tidak berkedip.
- Semua nominal menjadi `Rp••••••`: KPI, dompet, transaksi, target, portofolio, notifikasi, sumbu dan tooltip grafik.
- Mode privasi tidak mengubah data dan tidak memblokir aksi, tetapi export memerlukan konfirmasi.

## State

Setiap halaman data wajib punya:

- **Loading:** skeleton yang menyerupai layout akhir, bukan spinner kosong.
- **Empty:** alasan kosong dan satu aksi berikutnya. Contoh: "Belum ada transaksi. Catat pengeluaran pertama."
- **Error:** apa yang gagal dan tombol "Coba lagi". Tidak membocorkan stack trace.
- **Offline:** banner "Koneksi terputus, data mungkin belum terbaru" (indikator P0).
- **Success:** toast singkat, data langsung diperbarui.
- **Disabled:** tombol tidak aktif saat proses, dengan spinner.

## Gerakan dan Aksesibilitas

- Transisi 150-200 ms untuk hover, buka/tutup, dan perubahan tab. Tidak ada `animate-ping`, float, marquee, atau pulse tanpa henti.
- `prefers-reduced-motion: reduce` menghentikan semua animasi non-esensial.
- Fokus terlihat di semua elemen interaktif. Dialog dapat ditutup dengan Escape dan mengembalikan fokus.
- Target sentuh minimal 44×44 px dengan jarak yang cukup.
- Grafik punya judul yang menyatakan pertanyaan, ringkasan teks, dan tabel alternatif.
- Bahasa UI Indonesia yang ringkas. Istilah konsisten: Dompet, Transaksi, Target Tabungan, Portofolio, Watchlist, Laporan.

## Konten dan Kejujuran

- Data demo selalu berlabel "Data contoh" dan dapat dihapus.
- Harga saham menampilkan waktu update dan label "Data tertunda" atau "Harga simulasi" bila relevan.
- AI tidak menjamin return dan tidak memberi rekomendasi beli/jual spesifik.
- Tidak ada angka, testimoni, atau klaim keamanan tanpa bukti. Klaim keamanan hanya yang benar-benar diterapkan (RLS, HTTPS, bucket privat).
- Tidak memakai em dash di copy UI. Gunakan koma, titik, titik dua, atau tanda kurung.
