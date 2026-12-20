---
name: catatduit-testing
description: Strategi dan checklist pengujian CatatDuit: unit test engine keuangan, integration test RPC, RLS dua pengguna, market data mock, portofolio, AI 7 pertanyaan, export, dan E2E browser di 360/768/1440 px. Gunakan saat menulis test atau memverifikasi perubahan.
---

# CatatDuit - Testing

Sumber requirement: `PRD-CatatDuit.md` §9.1, §12, dan acceptance criteria tiap FR.

## Perintah target

Sesuaikan dengan `package.json` setelah scaffold:

| Tugas | Perintah |
| --- | --- |
| Typecheck | `npx tsc --noEmit` |
| Lint | `npm run lint` |
| Unit/integration | `npm test` |
| E2E | `npm run test:e2e` |
| Build | `npm run build` |
| Test export | `npm run test:export` (target) |
| Test RLS | `npm run test:rls` (target) |

Jangan mengklaim selesai jika `npx tsc --noEmit`, `npm run lint`, test relevan, atau `npm run build` belum dijalankan. Jika belum bisa dijalankan, katakan dengan jujur.

## Piramida pengujian

### 1. Unit test (fungsi murni)

Wajib untuk:

- Parser nominal: `25000`, `25.000`, `25rb`, `25k`, `1,5jt`, `1.5jt`; tolak `0`, negatif, huruf, desimal > 2 angka.
- Formatter: `Rp8.000.000`, `-Rp10.000`, `Rp••••••`, `37,5%`, `20 Des 2026`.
- Periode: batas bulan di `Asia/Jakarta`, pembanding periode setara, tahun kabisat, akhir bulan.
- Engine keuangan:
  - saldo dompet dari income/expense/transfer;
  - kekayaan bersih = dompet + aset non-kas + portofolio;
  - arus kas bersih dan saving rate (termasuk pemasukan 0 -> N/A);
  - delta KPI (pembanding 0 -> "baru"/"-");
  - progress goal, sisa target, kebutuhan per bulan, proyeksi;
  - peringatan overspending, lonjakan kategori (>= 40% dan >= Rp200.000), goal reminder.
- Portofolio:
  - avg cost moving average dengan fee beli;
  - realized P/L dengan fee jual;
  - unrealized P/L Rp dan %;
  - jual sebagian, jual semua, jual melebihi lots;
  - edit/hapus transaksi dan recalc kronologis;
  - fallback harga (`last_price` -> `previous_close` -> biaya perolehan).
- Guardrail AI: topik luar, data kurang, prompt injection, PII sanitization.
- Nama file export dan aturan batas 10.000 baris.

### 2. Integration test (database/RPC)

Wajib untuk:

- `create_transaction`: insert + saldo dompet berubah atomik; gagal di tengah -> rollback.
- `update_transaction`: reverse efek lama + apply efek baru; saldo akhir benar.
- `delete_transaction`: saldo kembali; lampiran dihapus.
- `create_transfer`: saldo asal turun, tujuan naik, tidak masuk pemasukan/pengeluaran.
- Idempotency: dua request dengan `idempotency_key` sama hanya membuat satu transaksi.
- `record_portfolio_transaction`: lots, avg cost, holding benar; jual melebihi lots ditolak.
- `add/update/delete_goal_contribution`: saved dan progress benar.
- Snapshot harian: upsert `(user_id, snapshot_date)` idempoten.
- Cache market data: TTL, fallback, stale, circuit breaker, mock provider.

### 3. RLS dan keamanan

Buat dua pengguna A dan B. Test minimal:

- A tidak dapat `SELECT`, `INSERT`, `UPDATE`, `DELETE` baris B di setiap tabel milik pengguna.
- A tidak dapat membaca/menghapus file `receipts` atau `avatars` milik B.
- Pengguna terautentikasi dapat membaca `stocks`, tetapi tidak dapat `INSERT/UPDATE/DELETE`.
- A tidak dapat memanggil RPC dengan ID dompet/transaksi/goal milik B.
- Service role key tidak muncul di bundle client.
- Route export dan AI memakai sesi server, bukan `user_id` dari request.
- Hapus akun menghapus data terkait dan file Storage.

### 4. Market data dan portofolio

- Mock provider deterministik: simbol dan tanggal sama -> harga sama.
- Provider timeout/5xx -> cache terakhir dipakai, stale ditandai, halaman tidak crash.
- 3 kegagalan berurutan -> circuit breaker melewati provider selama 5 menit.
- Quote lebih tua dari 15 menit pada jam bursa -> badge "Data tertunda".
- Tidak ada harga dan `previous_close` -> nilai pasar memakai biaya perolehan + badge.
- Batch quote maksimal 50 simbol; refresh manual cooldown 60 detik.
- Tidak ada panggilan provider dari browser.

### 5. AI evaluation

7 pertanyaan baku wajib dijawab benar dengan data demo:

1. Bagaimana kondisi keuangan saya bulan ini?
2. Berapa total kekayaan saya saat ini?
3. Saham apa yang memberikan keuntungan terbesar?
4. Berapa pengeluaran terbesar bulan ini?
5. Berapa lama lagi target tabungan saya tercapai?
6. Bagaimana perkembangan aset saya selama enam bulan terakhir?
7. Kategori apa yang pengeluarannya naik paling tinggi bulan ini?

Uji tambahan:

- Pengguna baru tanpa data -> "Data belum cukup" + checklist.
- Pemasukan 0 -> saving rate "N/A".
- Pertanyaan di luar domain -> ditolak sopan.
- Prompt injection di pesan/catatan transaksi -> tidak membocorkan system prompt/data.
- Provider gagal/timeout -> fallback lokal menjawab.
- Kuota 30 pesan/hari habis -> tidak memanggil LLM.
- Dua pengguna berbeda -> tidak ada kebocoran data.

Metrik: akurasi angka 100% terhadap engine; relevansi manual >= 4/5; p95 <= 6 detik.

### 6. Export

- Total di PDF, Excel, dan CSV sama dengan UI untuk periode yang sama.
- Transfer tidak masuk pemasukan/pengeluaran.
- Nama file sesuai pola.
- CSV aman untuk deskripsi dengan koma, kutip, dan baris baru.
- > 10.000 baris ditolak.
- Mode privasi meminta konfirmasi sebelum export.
- Pengguna A tidak dapat mengekspor data B.

### 7. E2E browser

Gunakan Playwright (lihat skill `webapp-testing`). Skenario minimum:

1. **Onboarding:** register -> onboarding -> tambah dompet -> catat transaksi pertama -> dashboard terisi.
2. **Data contoh:** pilih data contoh -> dashboard menampilkan kekayaan bersih Rp74.275.000 -> hapus data contoh -> data kembali kosong.
3. **Transaksi:** tambah pemasukan, pengeluaran, transfer -> saldo dompet benar, transfer tidak masuk pemasukan/pengeluaran.
4. **Edit/hapus:** edit nominal -> saldo dan dashboard berubah; hapus -> saldo kembali.
5. **Statistik:** pilih periode -> angka sama dengan dashboard untuk periode yang sama.
6. **Target:** buat target -> tambah kontribusi -> progress berubah; saldo dompet tidak berubah.
7. **Saham:** beli BBCA -> holding muncul; jual sebagian -> realized P/L dan sisa lots benar; jual melebihi lots ditolak.
8. **Watchlist & dividen:** tambah watchlist -> tidak memengaruhi kekayaan; catat dividen -> total return berubah.
9. **AI:** tanya 7 pertanyaan baku -> angka benar, periode/sumber disebut; pertanyaan luar domain ditolak.
10. **Export:** unduh PDF/Excel/CSV -> angka sama dengan UI.
11. **Mode privasi:** toggle -> semua nominal menjadi `Rp••••••`; reload -> tetap tersembunyi.
12. **Settings:** ubah nama -> tampil di dashboard; hapus akun -> diarahkan ke landing.

## Verifikasi visual dan responsif

- Periksa 360 px, 768 px, dan 1440 px.
- Tidak ada horizontal overflow, teks terpotong, atau kartu bertabrakan.
- Bottom nav tidak menutupi konten terakhir; FAB tidak menutupi aksi penting.
- Teks tidak di bawah 12 px.
- Fokus keyboard terlihat; dialog dapat ditutup Escape.
- Tidak ada error di console browser.
- Loading, empty, error, dan offline state tampil sesuai konteks.
- Mode privasi menyamarkan sumbu dan tooltip grafik.

## Data uji

Gunakan hanya data fiktif. Jangan memakai nama, email, nomor rekening, atau transaksi nyata.

Test vector utama ada di `catatduit-finance-engine` dan `catatduit-portfolio`:

- Kekayaan bersih demo: Rp74.275.000.
- Pemasukan 8.000.000, pengeluaran 5.000.000 -> saving rate 37,5%.
- BBCA 10 lots avg 9.000 last 9.750 -> +750.000 (+8,3%).
- Avg cost dengan fee beli 15.000: 9.015.
- Jual 5 lots di 9.500 fee 10.000 -> realized P/L 232.500.

## Checklist selesai

- [ ] `npx tsc --noEmit` lulus.
- [ ] `npm run lint` lulus.
- [ ] Unit test engine keuangan, parser, formatter, portofolio lulus.
- [ ] Integration test RPC, idempotency, rollback, snapshot lulus.
- [ ] Test RLS dua pengguna dan Storage lulus.
- [ ] Test market data (cache, stale, gagal, mock) lulus.
- [ ] AI 7 pertanyaan baku + adversarial lulus.
- [ ] Export identik dengan UI.
- [ ] E2E alur utama lulus di browser.
- [ ] Verifikasi visual 360/768/1440 dan console bersih.
- [ ] `npm run build` lulus.
- [ ] Laporan verifikasi jujur: apa yang diuji, bagaimana, dan apa yang belum.
