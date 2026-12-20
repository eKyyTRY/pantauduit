---
name: catatduit-reports
description: Laporan dan export CatatDuit: pratinjau, PDF, Excel (.xlsx), CSV transaksi, isi laporan bulanan/tahunan/kustom, nama file, batas baris, dan konsistensi angka dengan UI. Gunakan saat mengerjakan halaman Reports atau export.
---

# CatatDuit - Reports & Export

Sumber requirement: `PRD-CatatDuit.md` FR-14, §6, §9.

## Prinsip

1. **Satu sumber angka.** Laporan memakai service/query yang sama dengan dashboard dan halaman modul. Jangan menulis ulang rumus di builder export.
2. **Angka identik.** Untuk filter yang sama, angka di PDF/Excel/CSV harus sama dengan yang tampil di aplikasi.
3. **Periode jelas.** Setiap laporan mencantumkan periode, zona waktu `Asia/Jakarta`, dan waktu dibuat.
4. **Jujur.** Footer PDF: "Laporan dibuat otomatis oleh CatatDuit, bukan dokumen resmi." Jangan mengklaim laporan pajak/audit resmi.
5. **Aman.** File dibuat di server dan dikirim sebagai blob/signed URL berumur pendek, bukan URL publik permanen.

## Jenis laporan

| Jenis | Isi |
| --- | --- |
| Laporan Bulanan | Ringkasan pemasukan, pengeluaran, arus kas bersih, saving rate, komposisi kategori, saldo dompet, alokasi aset, ringkasan portofolio, progress goal |
| Laporan Tahunan | Ringkasan 12 bulan, total per kategori, rata-rata bulanan, pertumbuhan kekayaan |
| Rentang Kustom | Maksimal 5 tahun; struktur sama dengan bulanan dengan periode kustom |
| Export Transaksi | Data mentah transaksi sesuai filter (CSV) |

## Isi laporan

**Header:** nama pengguna, periode, tanggal dibuat, zona waktu, mode (bulanan/tahunan/kustom).

**Ringkasan eksekutif:**

- Total pemasukan, total pengeluaran, arus kas bersih, saving rate.
- Total saldo dompet, nilai aset non-kas, nilai pasar portofolio, kekayaan bersih.
- Perbandingan dengan periode setara sebelumnya bila tersedia.

**Rincian:**

- Pemasukan per kategori.
- Pengeluaran per kategori (nominal, persentase, delta vs pembanding).
- Daftar dompet aktif dan saldo.
- Daftar aset non-kas (harga perolehan, nilai saat ini, perubahan).
- Portofolio saham (lots, avg cost, harga terkini, nilai pasar, unrealized P/L, dividen).
- Target tabungan (target, saved, progress, deadline, status).
- Ringkasan bulanan untuk laporan tahunan.
- Catatan: transfer tidak termasuk pemasukan/pengeluaran.

**Footer:** disclaimer, nomor halaman, waktu generate, sumber data.

## Format file

### PDF

- Nama file: `CatatDuit_Laporan_Bulanan_2026-12.pdf`, `CatatDuit_Laporan_Tahunan_2026.pdf`, `CatatDuit_Laporan_Kustom_2026-01-01_2026-06-30.pdf`.
- Dibuat di server (mis. `@react-pdf/renderer` atau renderer server-side lain).
- Font mendukung karakter Indonesia; angka memakai format `Rp8.000.000`, persen 1 desimal koma.
- Tabel panjang dipecah per halaman dengan header berulang; jangan memotong baris di tengah.
- Sertakan ringkasan grafik sebagai teks/tabel agar tetap terbaca di PDF.
- Ukuran wajar (target < 5 MB untuk laporan bulanan).

### Excel (.xlsx)

- Nama file: `CatatDuit_Laporan_Bulanan_2026-12.xlsx`, `CatatDuit_Laporan_Tahunan_2026.xlsx`.
- Gunakan `exceljs` di server.
- Sheet wajib: `Ringkasan`, `Pemasukan`, `Pengeluaran`, `Transfer`, `Dompet`, `Aset`, `Portofolio`, `Goals`.
- Baris header tebal, freeze pane, lebar kolom terbaca, format angka Rupiah, tanggal Indonesia.
- Nominal disimpan sebagai angka (bukan teks) agar bisa dihitung pengguna.
- Sheet kosong tetap ada dengan header dan catatan "Tidak ada data pada periode ini".

### CSV transaksi

- Nama file: `CatatDuit_Transaksi_2026-12-01_2026-12-31.csv`.
- UTF-8 dengan BOM, delimiter koma.
- Kolom: `tanggal`, `jenis`, `kategori`, `dompet`, `dompet_tujuan`, `nominal`, `metode_pembayaran`, `deskripsi`.
- `jenis` berisi `income`, `expense`, `transfer` atau label Indonesia yang konsisten; dokumentasikan di header/README.
- Escape koma, kutip, dan baris baru di deskripsi sesuai standar CSV.
- Transfer tetap diekspor sebagai transfer, bukan pemasukan/pengeluaran.

## Batas dan performa

- Maksimal 10.000 baris transaksi per file. Jika melebihi, minta pengguna mempersempit rentang.
- Generate PDF/Excel p95 < 8 detik untuk data 1 bulan.
- Proses export tidak memblokir request lain; tampilkan loading state.
- Jangan menyimpan file permanen di Storage publik. Gunakan buffer response atau signed URL sementara.

## UI halaman Reports

Route: `/reports`.

- Pemilih jenis laporan (Bulanan, Tahunan, Kustom), periode, dan filter opsional.
- Pratinjau di layar sebelum export: ringkasan, tabel utama, dan catatan periode.
- Tombol `Export PDF`, `Export Excel`, `Export CSV Transaksi`.
- Loading state per tombol (spinner, disabled) dan error state dengan "Coba lagi".
- Jika mode privasi aktif, tampilkan dialog konfirmasi: "Mode privasi aktif. File export akan berisi nominal asli. Lanjutkan?"
- Empty state jika periode tidak punya data: jelaskan dan arahkan ganti periode.
- Toast sukses setelah file terunduh.

## Struktur file yang disarankan

```text
src/lib/export/
  data.ts          # ambil data laporan dari service yang sama dengan UI
  pdf.tsx          # builder PDF
  xlsx.ts          # builder Excel (exceljs)
  csv.ts           # builder CSV transaksi
  filenames.ts     # format nama file
src/app/api/export/pdf/route.ts
src/app/api/export/xlsx/route.ts
src/app/api/export/csv/route.ts
src/app/(app)/reports/page.tsx
tests/export-*.test.ts
```

## Test wajib

- Angka PDF/Excel/CSV sama dengan UI untuk periode yang sama (bandingkan total pemasukan, pengeluaran, net, kekayaan bersih, nilai portofolio).
- Transfer tidak muncul di total pemasukan/pengeluaran.
- Nama file sesuai pola dan periode.
- CSV aman untuk deskripsi yang mengandung koma, kutip, dan baris baru.
- Export > 10.000 baris ditolak dengan pesan jelas.
- Mode privasi meminta konfirmasi.
- Pengguna A tidak bisa mengekspor data pengguna B (route memakai sesi server).

## Checklist selesai

- [ ] Laporan memakai service/query yang sama dengan UI.
- [ ] PDF, Excel, dan CSV memuat angka yang identik.
- [ ] Header, periode, zona waktu, dan footer disclaimer ada.
- [ ] Sheet Excel lengkap dan nominal tersimpan sebagai angka.
- [ ] CSV UTF-8 BOM, delimiter koma, escaping benar.
- [ ] Batas 10.000 baris, nama file, dan konfirmasi mode privasi diterapkan.
- [ ] Export server-side, aman, dan tidak memakai URL publik permanen.
- [ ] Test konsistensi angka dan test keamanan lulus.
