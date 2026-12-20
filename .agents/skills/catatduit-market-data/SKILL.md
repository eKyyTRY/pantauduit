---
name: catatduit-market-data
description: Integrasi data pasar saham IDX untuk CatatDuit: adapter provider, cache quote dan history, TTL, cron, single-flight lock, circuit breaker, fallback, mode mock, dan label stale. Gunakan saat mengerjakan harga saham, sinkronisasi, atau kegagalan penyedia.
---

# CatatDuit - Market Data

Sumber requirement: `PRD-CatatDuit.md` FR-12, §6.6, §7.1, FR-11.

## Batas tegas

1. **Server-only.** Tidak ada pemanggilan API pasar dari browser. Semua lewat adapter di server.
2. **API key rahasia.** `MARKET_DATA_API_KEY` hanya di environment server. Jangan pernah memakai `NEXT_PUBLIC_`.
3. **Cache wajib.** Jangan memanggil provider untuk setiap page view.
4. **Jujur soal data.** Selalu simpan dan tampilkan `last_price_at`, `price_source`, dan status stale/delayed.
5. **Mode mock berlabel.** Tanpa API key, gunakan `MockMarketDataProvider` dan tampilkan "Harga simulasi". Jangan pernah menyajikan harga mock sebagai harga nyata.
6. **Tidak ada order saham.** Aplikasi hanya menampilkan data pasar; tidak terhubung ke sekuritas.

## Interface adapter

```ts
export interface MarketDataProvider {
  searchSymbols(query: string): Promise<StockSearchResult[]>;
  getQuote(symbol: string): Promise<Quote>;
  getQuotes(symbols: string[]): Promise<Quote[]>;
  getHistory(symbol: string, range: HistoryRange): Promise<PriceBar[]>;
  getCompanyProfile(symbol: string): Promise<CompanyProfile>;
}
```

- `Quote`: `symbol`, `price`, `previousClose`, `change`, `changePct`, `currency`, `source`, `fetchedAt`, `delayed`.
- `PriceBar`: `symbol`, `tradeDate`, `open`, `high`, `low`, `close`, `volume`, `source`.
- `HistoryRange`: `1M`, `3M`, `6M`, `1Y`, `ALL` (dipetakan ke rentang hari di adapter).
- Implementasi: `RealMarketDataProvider` (provider yang dipilih) dan `MockMarketDataProvider` (deterministik).
- Pilihan provider dilakukan lewat env `MARKET_DATA_PROVIDER`; jangan menulis asumsi provider di komponen UI.

## Cache dan tabel

| Data | Tabel | Kunci | TTL |
| --- | --- | --- | --- |
| Master saham & quote terakhir | `stocks` | `symbol` | Quote 5 menit jam bursa, 30 menit di luar jam bursa |
| History harian | `stock_price_history` | `(symbol, trade_date)` | Sampai hari perdagangan berikutnya |
| Profil perusahaan | `stocks` (nama, sektor, bursa, logo) | `symbol` | 30 hari atau sampai berubah |

Aturan:

- Quote disimpan di `stocks`: `last_price`, `previous_close`, `last_price_at`, `price_source`, `is_active`.
- `change` dan `change_pct` dihitung dari `last_price` dan `previous_close`, bukan disimpan sebagai sumber kebenaran.
- Data history tidak diambil ulang untuk `trade_date` yang sudah ada.
- Master awal minimal: BBCA, BBRI, BMRI, TLKM, ASII, ANTM, BBNI, UNVR, ICBP, INDF.
- Sinkronisasi master saham boleh dilakukan manual/server; client hanya membaca.

## Jam bursa dan TTL

- Jam bursa acuan: Senin-Jumat, 09:00-16:00 WIB. Hari libur mengikuti kalender bursa.
- Jam bursa: quote dianggap segar selama <= 5 menit; di luar jam bursa <= 30 menit.
- Stale jika `last_price_at` lebih tua dari 15 menit pada jam bursa, atau lebih tua dari TTL di luar jam bursa.
- Quote dengan `last_price_at` kosong dianggap belum tersedia.

## Alur refresh

```text
Halaman / API route / cron
  -> cek cache (stocks.last_price_at)
  -> jika masih segar: pakai cache
  -> jika kedaluwarsa:
       -> single-flight lock per simbol (hindari fetch bersamaan)
       -> batch maksimal 50 simbol per request
       -> panggil provider dengan timeout (mis. 8 detik)
       -> sukses: update stocks / stock_price_history
       -> gagal: pakai cache terakhir + tandai stale + log error
  -> UI menampilkan harga + timestamp + label jika perlu
```

Aturan operasional:

- **Cron** `/api/cron/market-sync` minimal setiap 10 menit pada jam bursa untuk simbol yang ada di holding/watchlist pengguna aktif; lindungi dengan `CRON_SECRET`.
- **On-demand** `/api/market/refresh`: hanya untuk simbol yang relevan, cooldown 60 detik per pengguna, dan tidak memanggil provider jika cache masih segar.
- **Single-flight**: gunakan lock di database (mis. tabel `market_refresh_locks` atau advisory lock) atau mekanisme setara; jangan mengandalkan memori proses serverless.
- **Batch**: gabungkan simbol unik dari holding + watchlist; maksimal 50 simbol per request.
- **Timeout**: setiap panggilan provider wajib timeout; jangan menggantung request pengguna.
- **Circuit breaker**: setelah 3 kegagalan berurutan, lewati provider selama 5 menit dan pakai cache. Setelah 5 menit, coba lagi satu kali.
- **Retry**: maksimal 1 retry untuk error jaringan/5xx, bukan untuk 4xx.
- **Logging**: catat simbol, provider, durasi, status, dan kode error. Jangan log API key atau data pengguna.

## Fallback harga

Urutan fallback saat menampilkan harga:

1. `last_price` yang segar.
2. `last_price` cache yang stale, dengan badge "Data tertunda" + waktu update.
3. `previous_close`, dengan label "Harga penutupan sebelumnya".
4. Tidak ada keduanya: nilai pasar memakai biaya perolehan dan badge "valuasi memakai harga perolehan".

- Jika provider mengembalikan harga delayed, simpan `price_source` dan tampilkan label "Delayed" bila relevan.
- Jangan menampilkan angka 0 sebagai harga yang tidak tersedia.
- Jangan menghapus holding atau watchlist saat harga gagal diambil.

## Mode mock

- Aktif jika `MARKET_DATA_PROVIDER=mock` atau `MARKET_DATA_API_KEY` tidak ada di lingkungan pengembangan.
- Harga deterministik per simbol dan tanggal (mis. hash simbol + tanggal), bukan angka acak setiap request.
- `price_source = 'mock'`, `last_price_at` diisi waktu seed, dan UI wajib menampilkan badge "Harga simulasi".
- Test memakai mock; jangan memanggil provider nyata di CI.
- Mode mock tidak boleh aktif diam-diam di production dengan data pengguna nyata tanpa label.

## Struktur file yang disarankan

```text
src/lib/market-data/
  types.ts          # Quote, PriceBar, HistoryRange, MarketDataProvider
  provider.ts       # pilih provider dari env, timeout, error mapping
  real-provider.ts  # implementasi provider nyata
  mock-provider.ts  # harga deterministik + label simulasi
  cache.ts          # baca/tulis stocks & stock_price_history
  refresh.ts        # single-flight, batch, circuit breaker, cooldown
  market-hours.ts   # jam bursa WIB, TTL, stale
src/app/api/market/refresh/route.ts
src/app/api/cron/market-sync/route.ts
tests/market-data-*.test.ts
```

## Checklist selesai

- [ ] Tidak ada fetch provider dari client; API key hanya di server.
- [ ] Quote dan history memakai cache dengan TTL yang benar.
- [ ] Single-flight lock, batch 50 simbol, timeout, retry terbatas, dan circuit breaker diterapkan.
- [ ] Cron dilindungi `CRON_SECRET`; cooldown refresh manual 60 detik.
- [ ] Fallback `last_price` -> stale -> `previous_close` -> biaya perolehan berjalan.
- [ ] UI menampilkan waktu update dan label "Data tertunda" / "Harga simulasi" bila relevan.
- [ ] Mode mock deterministik dan tidak menyamar sebagai data nyata.
- [ ] Test untuk cache hit, provider gagal, timeout, stale, dan fallback lulus.
