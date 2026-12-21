---
name: catatduit-responsive
description: Panduan responsif CatatDuit untuk mobile, tablet, dan desktop: breakpoint, AppShell, navigasi, grid, tabel, grafik, dialog/sheet, form, overflow, touch target, dan verifikasi 360/768/1440 px. Gunakan saat menata atau memeriksa tampilan lintas ukuran layar.
---

# CatatDuit - Responsive Agent

Sumber kebenaran: `DESIGN.md`, `.agents/skills/catatduit-ui/SKILL.md`, `.agents/skills/antislop-layoutmobile/SKILL.md`, dan `AGENTS.md`.

## Prinsip

1. **Mobile-first.** Tulis kelas dasar untuk layar sempit (target minimum 360 px), lalu tambah kolom/panel hanya saat ruang memang cukup (`sm:`, `md:`, `lg:`, `xl:`).
2. **Tiga state nyata.** Mobile (< 640 px), tablet (640-1023 px), desktop (>= 1024 px). Layout harus enak dipakai di 360, 768, dan 1440 px, bukan cuma di dua titik.
3. **Reflow, bukan mengecilkan desktop.** Kolom menumpuk, urutan boleh berubah, aksi utama tetap terlihat, dan informasi sekunder bisa dipindah ke sheet/detail.
4. **Tidak ada overflow horizontal.** `document.documentElement.scrollWidth` tidak boleh melebihi lebar viewport. Jangan menutupi bug dengan `overflow-x: hidden` di body.
5. **Target sentuh >= 44 px.** Tombol, ikon topbar, item navigasi, dan aksi baris nyaman disentuh; beri jarak antar target.
6. **Teks minimum 12 px.** Ikuti `catatduit-typography`; jangan mengecilkan font untuk memaksa konten muat.
7. **Token desain.** Pakai token warna di `globals.css`, tanpa glassmorphism, glow, atau shadow di kartu biasa.
8. **Angka tetap terbaca.** Nominal penting tidak boleh terpotong; pakai `tabular`, `min-w-0`, `break-words` bila perlu, dan `truncate` hanya untuk teks sekunder.

## Peta breakpoint

Tailwind default yang dipakai proyek: `sm` 640 px, `md` 768 px, `lg` 1024 px, `xl` 1280 px.

| Area | Mobile (< 640) | Tablet (640-1023) | Desktop (>= 1024) |
| --- | --- | --- | --- |
| Shell | Topbar ringkas + bottom nav 5 item | Sidebar rel ikon 72 px + topbar | Sidebar rel 72 px (bisa dilebarkan 228 px) + topbar |
| Navigasi utama | Bottom nav (`md:hidden`) + sheet "Lainnya" | Sidebar (`md:flex`), bottom nav hilang | Sidebar |
| Pencarian | Ikon topbar membuka dialog | Input pencarian di topbar (`md:flex`) | Input pencarian + shortcut `/` |
| Pemilih periode | Tersembunyi di topbar (ada di halaman) | Tersembunyi | Tampil (`lg:flex`) |
| Toggle privasi | Tersembunyi di topbar | Tampil (`sm:flex`) | Tampil |
| Tombol tambah | Bottom nav tombol `+` | FAB kanan bawah (`md:flex`) | FAB kanan bawah |
| Konten | 1 kolom, padding 16 px, `pb-24` | 2 kolom untuk KPI/form, chart tetap 1 kolom | Grid 2-4 kolom, max width 1320 px |
| Tabel | Scroll horizontal terkontrol atau tampilan baris/kartu | Scroll horizontal di dalam panel | Tabel penuh bila muat |
| Dialog | `w-[calc(100%-1.5rem)]`, isi bisa di-scroll | Lebar terbatas `max-w-*` | Lebar terbatas |
| Filter kompleks | Tombol filter membuka `Sheet` dari bawah | Sheet atau panel inline | Panel inline |

Kelas kontainer standar: `mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-8`.

## Pola komponen

### AppShell dan navigasi

- Topbar `sticky top-0 z-40 h-16`; di mobile hanya logo, ikon cari, notifikasi, dan avatar. Aksi sekunder jangan memaksa topbar melebar.
- Sidebar `hidden md:flex`, sticky `top-16`, tinggi `h-[calc(100vh-4rem)]`. Default rel ikon; label muncul saat dilebarkan. Setiap item ikon wajib punya `aria-label` dan tooltip saat collapse.
- Bottom nav `fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 h-[68px] md:hidden` dengan `pb-[env(safe-area-inset-bottom)]`. Isi: Dashboard, Transaksi, tombol `+`, Statistik, Lainnya.
- Konten utama wajib punya ruang bawah cukup (`pb-24 md:pb-28`) agar tidak tertutup bottom nav atau FAB.
- FAB `hidden md:flex`; di mobile fungsi tambah ada di bottom nav.

### Header dan ringkasan

- `PageHeader` default rata tengah dan bertumpuk; tombol aksi boleh turun ke baris sendiri.
- Header dengan `backHref` rata kiri; di mobile tombol aksi boleh wrap atau menjadi satu baris scroll.
- Grid KPI umum: `grid gap-4 sm:grid-cols-2 xl:grid-cols-4`. Strip KPI dashboard boleh `grid-cols-2 lg:grid-cols-4`.
- Nominal besar pakai `break-words` dan ukuran bertahap (`text-3xl sm:text-4xl`), jangan `whitespace-nowrap` di kartu sempit.

### Daftar, tabel, dan baris data

- Baris utama (transaksi, dompet, target) sebaiknya fleksibel: `flex flex-col gap-3 sm:flex-row sm:items-center`; nominal boleh pindah baris di mobile.
- Tabel lebar wajib dibungkus `<div className="overflow-x-auto">` dan punya `min-w-[...]` sesuai kolom. Jangan biarkan tabel mendorong lebar halaman.
- Aksi baris yang banyak pindahkan ke menu atau sheet di mobile; jangan menumpuk tombol sampai terpotong.
- Filter di mobile: tombol `Filter` (`md:hidden`) membuka sheet; panel filter inline memakai `hidden md:block`.

### Grafik

- Recharts memakai `ResponsiveContainer` dengan tinggi tetap yang nyaman (`h-56`/`h-64`); jangan lebar px statis.
- Judul kartu berupa pertanyaan/ringkasan, dan selalu sediakan tabel alternatif di dalam `ChartCard` (tabel dibungkus `overflow-x-auto`).
- Legend dan tooltip tidak boleh terpotong; di layar sempit legend menumpuk atau dipindah ke daftar di bawah chart.
- Sumbu dan label tetap >= 12 px; jangan memadatkan tick sampai bertabrakan.

### Dialog, sheet, dan form

- `DialogContent` di mobile: `w-[calc(100%-1.5rem)] max-w-*`, batasi tinggi (`max-h-[85vh]`) dan buat isi scroll internal; tombol aksi menumpuk penuh lebar di mobile.
- Sheet bawah untuk menu/filter: `max-h-[85vh] overflow-y-auto rounded-t-2xl`.
- Form: satu kolom di mobile, dua kolom mulai `sm:grid-cols-2`; label eksplisit, input `h-10`/`h-11`, tombol submit mudah dijangkau.
- Segmented control/tab boleh scroll horizontal (`overflow-x-auto`) dengan `shrink-0` pada item; jangan membungkus teks sampai sempit.

### Elemen kecil

- Tombol ikon minimal `size-10` (idealnya 44 px area sentuh); jangan menaruh banyak ikon berdesakan di topbar mobile.
- Gunakan `min-w-0` pada anak flex/grid yang berisi teks panjang, lalu `truncate` untuk nama sekunder dan `break-words` untuk nominal.
- Hindari `h-screen`/`100vh` untuk section; gunakan tinggi konten atau `dvh` bila memang perlu tinggi penuh.

## Anti-pattern yang dilarang

- Hanya dua state (mobile stack dan desktop grid) tanpa state tablet yang layak.
- Grid kolom tetap yang tidak runtuh di mobile, atau `grid-template-columns` px statis.
- `overflow-x: hidden` di body untuk menyembunyikan elemen yang meluber.
- Tabel desktop dipaksa masuk layar sempit sampai teks terpotong/kolom berdesakan.
- Menyembunyikan aksi penting di mobile tanpa jalur alternatif.
- Hover-only action yang tidak bisa diakses di sentuh.
- Font di bawah 12 px, nominal penting dipotong, atau tombol lebih kecil dari target sentuh.
- Modal terlalu tinggi tanpa scroll internal, atau konten tertutup bottom nav/FAB.

## Verifikasi wajib

1. Jalankan dev server dan periksa minimal 360 x 800, 768 x 1024, dan 1440 x 900.
2. Cek halaman utama: `/`, `/login`, `/dashboard`, `/transactions`, `/statistics`, `/wallets`, `/assets`, `/investments`, `/saving-goals`, `/assistant`, `/reports`, `/settings`, `/shared`.
3. Pastikan tidak ada overflow horizontal:
   ```js
   document.documentElement.scrollWidth <= window.innerWidth
   ```
4. Uji interaksi khas: buka/tutup sheet filter, dialog transaksi, menu Lainnya, sidebar collapse/expand, dan scroll tabel.
5. Cek keyboard/fokus, `aria-label` tombol ikon, dan target sentuh.
6. Jalankan:
   ```bash
   npx tsc --noEmit
   npm run lint
   npm run lint:type
   ```
7. Untuk screenshot/E2E gunakan `.agents/skills/webapp-testing` bila tersedia.

## Checklist

- [ ] Mobile 360 px: tanpa scroll horizontal, bottom nav tidak menutup konten, tombol dan nominal terbaca.
- [ ] Tablet 768 px: sidebar rel ikon tampil, KPI/form 2 kolom, tidak ada grid desktop yang sempit.
- [ ] Desktop 1440 px: konten maksimal 1320 px, sidebar bisa dilebarkan, grid multi-kolom rapi.
- [ ] Tabel lebar dibungkus `overflow-x-auto`; baris utama reflow di mobile.
- [ ] Dialog/sheet muat di layar, bisa di-scroll, dan aksi utama terjangkau.
- [ ] Target sentuh >= 44 px, teks >= 12 px, kontras dan fokus terlihat.
- [ ] Loading skeleton mengikuti layout responsif yang sama.
- [ ] `tsc`, `lint`, dan `lint:type` lulus.
