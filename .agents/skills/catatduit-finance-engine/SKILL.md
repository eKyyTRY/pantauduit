---
name: catatduit-finance-engine
description: Engine keuangan deterministik CatatDuit: saldo dompet, kekayaan bersih, arus kas, saving rate, aset, target tabungan, ambang peringatan, format Rupiah, dan edge case. Gunakan saat menulis atau mengubah perhitungan, laporan angka, KPI, atau test keuangan.
---

# CatatDuit - Finance Engine

Sumber requirement: `PRD-CatatDuit.md` §6, FR-04, FR-06, FR-07, FR-08, FR-09, FR-10.

## Prinsip inti

1. **Satu sumber kebenaran.** `transactions` adalah sumber arus kas. Saldo dompet, KPI, grafik, laporan, dan AI membaca data yang sama.
2. **Deterministik.** Semua angka dihitung di fungsi murni TypeScript atau SQL. LLM tidak pernah menghitung.
3. **Uang bukan float.** Database `NUMERIC(16,2)`, TypeScript `decimal.js`. Pembulatan hanya saat tampilan/export.
4. **Transfer bukan pemasukan/pengeluaran.** Transfer hanya memindahkan saldo antar dompet.
5. **Jangan double count.** Kas berasal dari dompet; saham berasal dari portofolio; aset non-kas berasal dari `assets`.
6. **Waktu mengikuti pengguna.** Semua batas periode dihitung di `Asia/Jakarta` (default), bukan UTC server.

## Formula inti

```text
total saldo dompet   = Σ wallets.current_balance (is_archived = false)
nilai aset non-kas   = Σ assets.current_value (yang sudah divaluasi)
nilai portofolio     = Σ (holding.lots × 100 × last_price)
kekayaan bersih      = total saldo dompet + nilai aset non-kas + nilai portofolio

pemasukan bulanan    = Σ transactions.amount (type = income, periode)
pengeluaran bulanan  = Σ transactions.amount (type = expense, periode)
arus kas bersih      = pemasukan - pengeluaran
saving rate          = (pemasukan - pengeluaran) / pemasukan × 100%

rata-rata bulanan    = total dalam rentang / jumlah bulan kalender yang disentuh rentang
delta KPI            = (nilai periode ini - nilai pembanding) / |nilai pembanding| × 100%
```

Catatan:

- MVP belum punya liabilitas, sehingga `kekayaan bersih = total aset`. Saat liabilitas tersedia (P1): `kekayaan bersih = total aset - total liabilitas`.
- Pada `net_worth_snapshots`: `wallets_total` = saldo dompet, `assets_total` = aset non-kas, `investments_total` = nilai pasar portofolio, `net_worth` = jumlah ketiganya.
- Saving rate saat pemasukan = 0 adalah `N/A`, bukan 0 atau tak hingga. Saving rate negatif valid dan ditampilkan sebagai peringatan.
- Delta saat pembanding = 0 ditampilkan "baru" atau "-", bukan tak hingga.

## Aturan periode dan pembanding

- "Bulan ini" = tanggal 1 pukul 00:00:00 sampai sekarang di zona waktu pengguna.
- Delta KPI membandingkan potongan setara: tanggal 1 sampai hari ini vs tanggal 1 sampai tanggal yang sama di bulan sebelumnya. Contoh 20 Desember 2026 dibandingkan dengan 1-20 November 2026, bukan November penuh.
- Grafik tren bulanan memakai bulan kalender penuh; bulan berjalan diberi penanda "sampai hari ini".
- Rentang kustom dibatasi maksimal 5 tahun.
- Perbandingan antarbulan selalu memakai panjang periode yang setara.
- Hari libur dan akhir pekan tetap dihitung sebagai hari kalender.

## Saldo dompet dan transfer

```text
saldo dompet = initial_balance
             + Σ income ke dompet
             - Σ expense dari dompet
             + Σ transfer masuk (to_wallet_id = dompet)
             - Σ transfer keluar (wallet_id = dompet)
```

- `wallets.current_balance` adalah cache. Perubahan transaksi dan saldo terjadi dalam satu transaksi database (RPC), bukan dua request terpisah.
- Transfer disimpan sebagai satu baris: `type = 'transfer'`, `wallet_id` = asal, `to_wallet_id` = tujuan, `category_id = NULL`.
- Dompet asal dan tujuan wajib berbeda; dompet arsip tidak boleh menerima transaksi/transfer baru.
- Jika saldo asal tidak cukup, tampilkan peringatan dan minta konfirmasi. Saldo negatif valid secara data dan ditandai merah di UI.
- Fungsi rekonsiliasi harus bisa menghitung ulang `current_balance` dari `initial_balance` + seluruh transaksi.
- Mengubah `initial_balance` tidak membuat atau menghapus transaksi; riwayat transaksi tidak berubah.

## Aset non-kas

```text
perubahan nilai aset   = current_value - purchase_price
perubahan nilai aset % = (current_value - purchase_price) / purchase_price × 100%
porsi aset             = nilai aset / total nilai aset × 100%
```

- `purchase_price` dan `current_value` adalah nilai total, bukan harga per satuan.
- Aset tanpa `current_value` berstatus "belum divaluasi" dan tidak boleh dianggap 0 tanpa peringatan.
- Jika `purchase_price = 0`, persentase perubahan adalah "-", bukan pembagian nol.
- Kategori `cash` dan `stock` tidak dapat diinput di `assets`. Keduanya tampil sebagai kategori turunan.
- Memperbarui nilai aset menambah baris di `asset_valuations` (append-only).

## Target tabungan

```text
saved goal          = Σ goal_contributions.amount
progress goal %     = min(saved / target × 100, 100)
sisa target         = max(target - saved, 0)
bulan tersisa       = max(ceil((deadline - hari ini) / 30), 1)
kebutuhan per bulan = sisa target / bulan tersisa
proyeksi selesai    = hari ini + ceil(sisa / rata-rata kontribusi 3 bulan terakhir) bulan
```

- Kontribusi goal adalah earmark. Kontribusi tidak mengurangi saldo dompet dan tidak membuat transaksi.
- Jika `saved > target`, progress bar tetap 100%, tetapi tampilkan badge "Target terlampaui" beserta kelebihannya.
- Status `achieved` otomatis saat `saved >= target`; jika target diedit naik sehingga `target > saved`, status kembali `active`.
- Target yang melewati deadline dan belum tercapai berstatus "Terlambat", bukan dihapus.
- On-track jika proyeksi selesai <= deadline. Jika rata-rata kontribusi 3 bulan terakhir = 0, status "belum ada data".
- Pembagi proyeksi tidak boleh nol.

## Portofolio saham

Formula lengkap ada di skill `catatduit-portfolio`. Ringkasan untuk engine:

```text
lembar saham     = lots × 100
nilai pasar      = lembar saham × last_price
biaya perolehan  = lembar saham × avg_cost_per_share
unrealized P/L   = nilai pasar - biaya perolehan
unrealized P/L % = unrealized P/L / biaya perolehan × 100%
realized P/L     = ((harga_jual - avg_cost) × lots × 100) - fee_jual
total return     = unrealized P/L + realized P/L + total dividen
```

- Biaya beli masuk ke avg cost; biaya jual mengurangi realized P/L.
- Jika harga tidak tersedia: fallback ke `previous_close`; jika tidak ada, nilai pasar memakai biaya perolehan dan diberi badge "valuasi memakai harga perolehan".
- Portofolio tidak boleh dihitung dua kali di `assets`.

## Peringatan deterministik

| Peringatan | Aturan |
| --- | --- |
| Pengeluaran melebihi pemasukan | `pengeluaran bulan berjalan > pemasukan bulan berjalan` |
| Lonjakan kategori | `pengeluaran kategori bulan ini - rata-rata 3 bulan sebelumnya >= Rp200.000` DAN kenaikan `>= 40%` |
| Saving rate turun | Saving rate periode ini lebih rendah dari periode setara sebelumnya; tampilkan sebagai insight dengan delta |
| Target mendekati tenggat | Deadline <= 30 hari dan progress < 80% |
| Target tidak ada kontribusi | Tidak ada kontribusi >= 30 hari |
| Target terlambat | Deadline sudah lewat dan saved < target |
| Harga saham stale | `last_price_at` lebih tua dari 15 menit pada jam bursa |
| Harga tidak tersedia | Tidak ada `last_price` dan `previous_close` |

Semua peringatan dihitung on-the-fly dari data, bukan disimpan, kecuali riwayat chat AI.

## Format dan pembulatan

| Nilai | Format |
| --- | --- |
| Rupiah | `Rp8.000.000` (tanpa desimal) |
| Rupiah negatif | `-Rp10.000` |
| Mode privasi | `Rp••••••` |
| Persen | 1 desimal, koma: `37,5%`; delta positif `+`, negatif `-` |
| Harga saham IDX | `Rp9.750` (tanpa desimal) |
| Lots | bilangan bulat |
| Tanggal | `20 Des 2026` |
| Tanggal + waktu | `20 Des 2026, 14:05 WIB` |

- Pembulatan tampilan memakai `ROUND_HALF_UP`; nilai mentah tetap disimpan.
- Parser nominal menerima `25000`, `25.000`, `25rb`, `25k`, `1,5jt`, `1.5jt`. Hasil parsing ditampilkan sebelum disimpan.
- Nominal wajib > 0 dan maksimal 15 digit; tolak desimal lebih dari 2 angka.

## Test vector wajib

Data demo PRD §16.1:

```text
Dompet: BCA 18.500.000 + DANA 1.250.000 + Tunai 750.000 + RDN 5.000.000
Total saldo = 25.500.000

Aset non-kas: Emas 14.500.000 + Reksa dana 11.200.000 = 25.700.000
Portofolio: BBCA 9.750.000 + BBRI 8.600.000 + TLKM 4.725.000 = 23.075.000
Kekayaan bersih = 25.500.000 + 25.700.000 + 23.075.000 = 74.275.000

Pemasukan bulan ini 8.000.000, pengeluaran 5.000.000
Arus kas bersih = 3.000.000
Saving rate = 3.000.000 / 8.000.000 × 100% = 37,5%
```

Portofolio:

```text
BBCA: 10 lots × 100 = 1.000 lembar; avg 9.000; last 9.750
  cost = 9.000.000; market = 9.750.000; unrealized = +750.000 (+8,3%)

BBRI: 20 lots = 2.000 lembar; avg 4.500; last 4.300
  cost = 9.000.000; market = 8.600.000; unrealized = -400.000 (-4,4%)

TLKM: 15 lots = 1.500 lembar; avg 3.000; last 3.150
  cost = 4.500.000; market = 4.725.000; unrealized = +225.000 (+5,0%)

Total cost = 22.500.000; total market = 23.075.000
Unrealized = +575.000 (+2,6%); dividen = 345.000
```

Contoh avg cost dengan biaya beli:

```text
Beli 10 lots (1.000 lembar) di 9.000, fee beli 15.000
avg_cost = (0 + 1.000 × 9.000 + 15.000) / 1.000 = 9.015

Jual 5 lots (500 lembar) di 9.500, fee jual 10.000
realized P/L = ((9.500 - 9.015) × 500) - 10.000 = 232.500
Sisa 5 lots, avg cost tetap 9.015
```

Target tabungan:

```text
Dana Darurat: target 30.000.000, saved 18.000.000
progress = 60%; sisa = 12.000.000
```

## Edge case

| Kasus | Perilaku |
| --- | --- |
| Pemasukan periode = 0 | Saving rate "N/A" |
| Pengeluaran > pemasukan | Arus kas negatif, saving rate negatif, tampilkan peringatan |
| Pembanding = 0 | Delta "baru" atau "-" |
| Transfer ke dompet sendiri | Tolak |
| Saldo asal tidak cukup | Konfirmasi, lalu saldo negatif ditandai |
| Tanggal transaksi di masa depan | Tolak (fitur terjadwal P1) |
| Kategori/dompet arsip | Tolak untuk transaksi baru; tetap tampil di histori |
| Aset belum divaluasi | Kecualikan dari total dengan peringatan, jangan anggap 0 |
| Goal deadline lewat | Status "Terlambat", progress tetap dihitung |
| Harga saham tidak ada | Fallback `previous_close`, lalu biaya perolehan + badge |
| Jual saham melebihi lots | Tolak, tampilkan lots tersedia |
| Edit riwayat saham membuat lots negatif | Tolak seluruh perubahan |
| Data contoh dihapus | Hapus hanya baris `is_demo = true` milik pengguna |

## Anti-pattern

- Jangan memakai `Number` biasa untuk penjumlahan uang dalam jumlah besar tanpa `decimal.js`.
- Jangan menghitung ulang saldo di komponen UI dengan cara berbeda dari engine.
- Jangan memasukkan transfer ke total pemasukan/pengeluaran.
- Jangan menjumlahkan dompet + aset kas + saham dua kali.
- Jangan memakai `new Date()` tanpa zona waktu pengguna untuk batas bulan.
- Jangan membulatkan nilai sebelum perhitungan selesai.
- Jangan menaruh angka bisnis di prompt LLM.

## Checklist selesai

- [ ] Rumus diimplementasikan di `src/lib/finance/` atau SQL, bukan di komponen/LLM.
- [ ] Uang memakai `NUMERIC`/`decimal.js`; tidak ada float untuk aritmetika uang.
- [ ] Transfer dikecualikan dari pemasukan/pengeluaran.
- [ ] Kas dan saham tidak dihitung dua kali.
- [ ] Test vector demo dan kasus edge lulus.
- [ ] Format Rupiah, persen, tanggal, dan mode privasi konsisten.
- [ ] Angka di dashboard, statistik, laporan, dan AI identik.
