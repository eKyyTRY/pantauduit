---
name: catatduit-portfolio
description: Portofolio saham CatatDuit: pencatatan beli/jual manual, lots IDX, average cost, unrealized/realized P/L, watchlist, dividen, alokasi, dan snapshot performa. Gunakan saat mengerjakan halaman Investments, transaksi saham, atau perhitungan P/L.
---

# CatatDuit - Stock Portfolio

Sumber requirement: `PRD-CatatDuit.md` FR-11, §6.2, §6.6, §7.

## Batas fitur

- Kepemilikan saham dicatat **manual** oleh pengguna. Tidak ada integrasi order, rekening sekuritas, atau transaksi otomatis.
- Harga pasar berasal dari cache/API (lihat `catatduit-market-data`).
- 1 lot = 100 lembar untuk IDX. Saham pasar lain dan fractional share masuk P2.
- Watchlist tidak memengaruhi kepemilikan atau kekayaan bersih.
- Dividen tidak mengubah saldo dompet secara otomatis.

## Entitas

| Entitas | Isi |
| --- | --- |
| `stocks` | Master global: symbol, name, exchange, sector, last_price, previous_close, last_price_at, price_source |
| `portfolio_transactions` | user_id, symbol, type (buy/sell), lots, price_per_share, fee, transaction_date, note |
| `portfolio_holdings` | View/cache turunan: lots, avg_cost_per_share, cost_basis, last_price, market_value, unrealized_pl, unrealized_pl_pct, realized_pl, dividends_total |
| `watchlist` | user_id, symbol, note; unik `(user_id, symbol)` |
| `dividends` | user_id, symbol, amount, payment_date, note |
| `portfolio_snapshots` | user_id, snapshot_date, market_value, cost_basis, unrealized_pl |

## Formula

```text
lembar saham     = lots × 100
nilai pasar      = lembar saham × last_price
biaya perolehan  = lembar saham × avg_cost_per_share
unrealized P/L   = nilai pasar - biaya perolehan
unrealized P/L % = unrealized P/L / biaya perolehan × 100%
realized P/L     = ((harga_jual - avg_cost) × lots × 100) - fee_jual
total return     = unrealized P/L + realized P/L + total dividen
bobot saham      = nilai pasar saham / total nilai pasar portofolio × 100%
```

Average cost (moving average):

```text
avg_cost_baru = (lembar_lama × avg_cost_lama + lots_beli × 100 × harga_beli + fee_beli)
                / (lembar_lama + lots_beli × 100)
```

Aturan:

- Saat membeli, `fee_beli` masuk ke biaya perolehan.
- Saat menjual, `avg_cost_per_share` tidak berubah. `fee_jual` mengurangi realized P/L.
- Jika seluruh lots terjual, `avg_cost_per_share` direset ke 0.
- Semua transaksi dihitung ulang secara kronologis (tanggal, lalu `created_at`) setiap ada tambah/edit/hapus.
- Jika pada titik mana pun lots menjadi negatif, perubahan ditolak seluruhnya dan jelaskan transaksi penyebab.
- Jual melebihi lots yang dimiliki ditolak dengan pesan "Lots tersedia: X".
- `last_price` kosong: fallback `previous_close`; jika tidak ada, nilai pasar memakai biaya perolehan dan tampilkan badge "valuasi memakai harga perolehan".
- Harga stale ditampilkan dengan badge "Data tertunda" dan waktu update.
- `portfolio_holdings` tidak pernah diedit manual; selalu diturunkan dari transaksi.
- Dividen menambah `dividends_total` dan total return; tidak mengubah avg cost atau lots.

## Contoh test vector

```text
Beli 10 lots BBCA di 9.000, fee 15.000
avg_cost = (0 + 1.000 × 9.000 + 15.000) / 1.000 = 9.015

Jual 5 lots BBCA di 9.500, fee 10.000
realized P/L = ((9.500 - 9.015) × 500) - 10.000 = 232.500
Sisa 5 lots, avg cost 9.015, cost basis 4.507.500

Harga terakhir 9.750:
nilai pasar = 500 × 9.750 = 4.875.000
unrealized P/L = 4.875.000 - 4.507.500 = 367.500
unrealized P/L % = 367.500 / 4.507.500 × 100% = 8,2%
```

Data demo PRD §16.1:

```text
BBCA 10 lots avg 9.000 last 9.750 -> market 9.750.000, +750.000 (+8,3%)
BBRI 20 lots avg 4.500 last 4.300 -> market 8.600.000, -400.000 (-4,4%)
TLKM 15 lots avg 3.000 last 3.150 -> market 4.725.000, +225.000 (+5,0%)
Total cost 22.500.000; market 23.075.000; unrealized +575.000 (+2,6%)
Dividen BBCA 225.000 + TLKM 120.000 = 345.000
```

## Halaman dan komponen

Route: `/investments` dengan tab `?tab=portfolio|watchlist|transactions|dividends`, detail `/investments/[symbol]`.

**Tab Portofolio:**

- Ringkasan: nilai pasar, biaya perolehan, unrealized P/L (Rp & %), realized P/L, total dividen, total return.
- Tabel: kode, nama perusahaan, lots, avg cost, harga terkini, nilai pasar, unrealized P/L (Rp & %), bobot.
- Alokasi per saham (donut) dan grafik performa (1M/3M/6M/1Y/ALL).
- Tombol "Tambah Transaksi" dan "Refresh Harga" dengan cooldown.
- Modal transaksi: cari saham, Beli/Jual, lots, harga per lembar (default harga terkini), fee, tanggal, catatan. Tampilkan estimasi total, nilai pasar, unrealized P/L, dan realized P/L (untuk jual).

**Tab Watchlist:**

- Daftar saham pantau: kode, nama, harga terakhir, perubahan harian (Rp & %), waktu update, catatan.
- Tambah/hapus dari master; pencarian kode/nama; urutan default terbaru.

**Tab Riwayat Transaksi:**

- Tanggal, kode, jenis, lots, harga per lembar, fee, total, catatan.
- Filter kode, jenis, rentang tanggal; edit/hapus dengan konfirmasi.

**Tab Dividen:**

- Tanggal bayar, kode, nominal bersih, catatan; total per saham dan keseluruhan.

**Detail saham:**

- Harga terkini, perubahan harian, persentase, waktu update, label delayed/stale.
- Grafik historis 1M/3M/6M/1Y; info perusahaan (nama, bursa, sektor).
- Posisi pengguna: lots, avg cost, nilai pasar, unrealized P/L, riwayat transaksi, dividen.

## Snapshot dan performa

- `portfolio_snapshots` di-upsert harian (cron `/api/cron/snapshots`) berisi `market_value`, `cost_basis`, `unrealized_pl`.
- Grafik performa memakai snapshot + harga terkini. Jika snapshot belum cukup, tampilkan empty state yang menjelaskan, bukan garis datar palsu.
- `net_worth_snapshots.investments_total` = total nilai pasar portofolio pada tanggal snapshot.

## Edge case

| Kasus | Perilaku |
| --- | --- |
| Jual melebihi lots | Tolak, tampilkan lots tersedia |
| Edit transaksi lama membuat lots negatif | Tolak seluruh perubahan |
| Hapus transaksi beli yang membuat lots negatif | Tolak |
| Jual semua lots | Avg cost reset 0, holding tetap ada dengan lots 0 atau dihapus dari tampilan aktif |
| Harga tidak tersedia | Fallback `previous_close`, lalu biaya perolehan + badge |
| Harga stale | Tampilkan cache + "Data tertunda" |
| Simbol tidak ada di master | Tidak bisa ditambahkan; arahkan ke pencarian master |
| Watchlist duplikat | Tolak / idempoten |
| Dividen untuk saham yang tidak dimiliki | Boleh dicatat sebagai dividen historis, tetapi beri label "tidak ada holding aktif" |
| Stock split / bonus share | P1; MVP tidak menghitung otomatis, pengguna dapat menyesuaikan transaksi manual |
| Fee 0 | Valid |
| Price 0 | Tidak valid untuk transaksi |

## Checklist selesai

- [ ] Avg cost memakai moving average dan memasukkan fee beli.
- [ ] Realized P/L mengurangi fee jual; unrealized P/L memakai harga terkini.
- [ ] Recalc kronologis menolak lots negatif.
- [ ] Watchlist, dividen, dan detail saham tidak memengaruhi kepemilikan secara keliru.
- [ ] Harga fallback dan label stale/delayed tampil.
- [ ] Snapshot dan grafik performa memakai data nyata.
- [ ] Test vector di atas lulus.
- [ ] Angka portofolio sama di dashboard, halaman Investments, laporan, dan AI.
