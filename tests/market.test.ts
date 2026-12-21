import test from "node:test";
import assert from "node:assert/strict";
import { MockMarketDataProvider } from "../src/lib/market-data/mock-provider";
import {
  combineGoldHistory,
  getGoldHistory,
  getGoldQuote,
  goldPerGramFromUsd,
  resetGoldCachesForTests,
} from "../src/lib/market-data/gold";
import {
  fetchHistory,
  getProvider,
  refreshQuotes,
  resetCircuitBreakerForTests,
} from "../src/lib/market-data/refresh";
import { MASTER_SYMBOLS, type PriceBar } from "../src/lib/market-data/types";
import {
  extractYahooQuoteNumbers,
  parseYahooHistory,
  parseYahooQuote,
  toYahooSymbol,
  type YahooChartResult,
} from "../src/lib/market-data/yahoo";

process.env.MARKET_DATA_PROVIDER = "mock";

test("mock provider deterministik untuk simbol dan tanggal yang sama", async () => {
  const provider = new MockMarketDataProvider();
  const first = await provider.getQuote("bbca");
  const second = await provider.getQuote("BBCA");
  assert.equal(first.symbol, "BBCA");
  assert.equal(first.price, second.price);
  assert.equal(first.previousClose, second.previousClose);
  assert.equal(first.change, first.price - first.previousClose);
  assert.equal(first.currency, "IDR");
  assert.equal(first.source, "mock");
  assert.ok(first.price > 0);
  assert.ok(first.previousClose > 0);
});

test("mock history deterministik dan berurutan", async () => {
  const provider = new MockMarketDataProvider();
  const barsA = await provider.getHistory("TLKM", "1M");
  const barsB = await provider.getHistory("tlkm", "1M");
  assert.equal(barsA.length, 30);
  assert.deepEqual(barsA, barsB);
  const dates = barsA.map((bar) => bar.tradeDate);
  assert.deepEqual(dates, [...dates].sort());
  assert.equal(new Set(dates).size, dates.length);
  assert.ok(barsA.every((bar) => bar.symbol === "TLKM" && bar.close > 0 && bar.source === "mock"));
});

test("refreshQuotes membersihkan duplikat dan memakai mode mock saat MARKET_DATA_PROVIDER=mock", async () => {
  resetCircuitBreakerForTests();
  const result = await refreshQuotes([" bbca ", "BBCA", "tlkm"]);
  assert.equal(result.source, "mock");
  assert.equal(result.skipped, false);
  assert.deepEqual(result.errors, []);
  assert.equal(result.quotes.length, 2);
  const symbols = result.quotes.map((quote) => quote.symbol).sort();
  assert.deepEqual(symbols, ["BBCA", "TLKM"]);
});

test("refreshQuotes membatasi batch maksimum 50 simbol", async () => {
  resetCircuitBreakerForTests();
  const symbols = Array.from({ length: 80 }, (_, index) => `SYM${String(index).padStart(3, "0")}`);
  const result = await refreshQuotes(symbols);
  assert.ok(result.quotes.length <= 50);
  assert.equal(result.source, "mock");
});

test("fetchHistory memakai provider aktif dan rentang yang diminta", async () => {
  const bars = await fetchHistory("bbca", "3M");
  assert.equal(bars.length, 90);
  assert.ok(bars.every((bar) => bar.symbol === "BBCA" && bar.source === "mock"));
});

test("master saham berisi daftar lengkap saham IDX", () => {
  assert.ok(MASTER_SYMBOLS.length >= 800);
  assert.equal(new Set(MASTER_SYMBOLS).size, MASTER_SYMBOLS.length);
  assert.ok(MASTER_SYMBOLS.includes("BBCA"));
  assert.ok(MASTER_SYMBOLS.includes("TLKM"));
  assert.ok(MASTER_SYMBOLS.includes("AADI"));
});

test("provider default adalah Yahoo saat MARKET_DATA_PROVIDER tidak diisi", () => {
  const previous = process.env.MARKET_DATA_PROVIDER;
  delete process.env.MARKET_DATA_PROVIDER;
  try {
    assert.equal(getProvider().name, "yahoo");
  } finally {
    process.env.MARKET_DATA_PROVIDER = previous;
  }
});

test("toYahooSymbol menambahkan suffix .JK untuk saham IDX", () => {
  assert.equal(toYahooSymbol("bbca"), "BBCA.JK");
  assert.equal(toYahooSymbol("BBCA.JK"), "BBCA.JK");
  assert.equal(toYahooSymbol("GC=F"), "GC=F");
  assert.equal(toYahooSymbol("^JKSE"), "^JKSE");
});

const SAMPLE_CHART: YahooChartResult = {
  meta: {
    currency: "IDR",
    symbol: "BBCA.JK",
    regularMarketPrice: 5975,
    chartPreviousClose: 5800,
    regularMarketTime: 1_766_037_600,
  },
  timestamp: [
    Date.UTC(2026, 11, 14, 2, 0, 0) / 1000,
    Date.UTC(2026, 11, 15, 2, 0, 0) / 1000,
    Date.UTC(2026, 11, 16, 2, 0, 0) / 1000,
    Date.UTC(2026, 11, 17, 2, 0, 0) / 1000,
    Date.UTC(2026, 11, 18, 2, 0, 0) / 1000,
  ],
  indicators: {
    quote: [{ close: [5800, 5675, 5700, 5600, 5975] }],
  },
};

test("parseYahooQuote memakai harga terakhir dan penutupan sebelumnya", () => {
  const quote = parseYahooQuote(SAMPLE_CHART, "bbca");
  assert.equal(quote.symbol, "BBCA");
  assert.equal(quote.price, 5975);
  assert.equal(quote.previousClose, 5600);
  assert.equal(quote.change, 375);
  assert.ok(Math.abs(quote.changePct - (375 / 5600) * 100) < 1e-9);
  assert.equal(quote.currency, "IDR");
  assert.equal(quote.source, "provider");
  assert.equal(quote.delayed, false);
  assert.equal(quote.fetchedAt, new Date(1_766_037_600 * 1000).toISOString());
});

test("extractYahooQuoteNumbers memakai chartPreviousClose bila hanya ada satu penutupan", () => {
  const numbers = extractYahooQuoteNumbers({
    meta: { regularMarketPrice: 1200, chartPreviousClose: 1150 },
    timestamp: [Date.UTC(2026, 11, 18, 2, 0, 0) / 1000],
    indicators: { quote: [{ close: [1200] }] },
  });
  assert.equal(numbers.price, 1200);
  assert.equal(numbers.previousClose, 1150);
});

test("parseYahooHistory memetakan tanggal Jakarta, mengurutkan, dan melewati close kosong", () => {
  const bars = parseYahooHistory(
    {
      meta: {},
      timestamp: [
        Date.UTC(2026, 11, 15, 2, 0, 0) / 1000,
        Date.UTC(2026, 11, 14, 2, 0, 0) / 1000,
        Date.UTC(2026, 11, 16, 2, 0, 0) / 1000,
        Date.UTC(2026, 11, 17, 2, 0, 0) / 1000,
      ],
      indicators: { quote: [{ close: [5675, 5800, null, 5600] }] },
    },
    "bbca",
  );
  assert.deepEqual(
    bars.map((bar) => [bar.tradeDate, bar.close]),
    [
      ["2026-12-14", 5800],
      ["2026-12-15", 5675],
      ["2026-12-17", 5600],
    ],
  );
  assert.ok(bars.every((bar) => bar.symbol === "BBCA" && bar.source === "provider"));
});

test("goldPerGramFromUsd mengonversi ons troy ke gram", () => {
  const value = goldPerGramFromUsd(3677.9, 18405);
  const expected = Math.round(((3677.9 * 18405) / 31.1034768) * 100) / 100;
  assert.equal(value, expected);
  assert.ok(value > 2_000_000 && value < 2_300_000);
  assert.ok(goldPerGramFromUsd(4000, 18405) > value);
});

test("combineGoldHistory meneruskan kurs terakhir untuk tanggal tanpa data FX", () => {
  const goldBars: PriceBar[] = [
    { symbol: "GOLD", tradeDate: "2026-12-14", close: 3600, source: "provider" },
    { symbol: "GOLD", tradeDate: "2026-12-15", close: 3650, source: "provider" },
    { symbol: "GOLD", tradeDate: "2026-12-16", close: 3700, source: "provider" },
  ];
  const fxBars: PriceBar[] = [
    { symbol: "USDIDR", tradeDate: "2026-12-14", close: 18300, source: "provider" },
    { symbol: "USDIDR", tradeDate: "2026-12-16", close: 18400, source: "provider" },
  ];
  const points = combineGoldHistory(goldBars, fxBars);
  assert.equal(points.length, 3);
  assert.equal(points[0].close, goldPerGramFromUsd(3600, 18300));
  assert.equal(points[1].close, goldPerGramFromUsd(3650, 18300));
  assert.equal(points[2].close, goldPerGramFromUsd(3700, 18400));
});

test("gold quote dan riwayat memakai data mock saat mode mock aktif", async () => {
  resetGoldCachesForTests();
  const quote = await getGoldQuote();
  assert.equal(quote.source, "mock");
  assert.equal(quote.price_per_gram, 1_450_000);
  assert.ok(quote.price_per_ounce_usd > 0);
  assert.ok(quote.usd_idr > 0);
  const history = await getGoldHistory("1M");
  assert.equal(history.length, 30);
  const dates = history.map((point) => point.date);
  assert.deepEqual(dates, [...dates].sort());
  assert.ok(history.every((point) => point.close > 0));
});
