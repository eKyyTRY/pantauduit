import { addDays, format, parseISO } from "date-fns";
import type { GoldQuote } from "../types";
import { todayISO } from "../format";
import type { HistoryRange, PriceBar } from "./types";
import {
  extractYahooQuoteNumbers,
  fetchYahooChart,
  parseYahooHistory,
  YAHOO_RANGE_MAP,
} from "./yahoo";

export const GRAMS_PER_TROY_OUNCE = 31.1034768;

export interface GoldHistoryPoint {
  date: string;
  close: number;
}

interface GoldApiResponse {
  price?: number;
  updatedAt?: string;
}

interface ErApiResponse {
  rates?: { IDR?: number };
  time_last_update_unix?: number;
}

function cacheTtlMs(): number {
  const raw = Number(process.env.MARKET_DATA_CACHE_TTL_SECONDS ?? 300);
  const seconds = Number.isFinite(raw) && raw >= 0 ? raw : 300;
  return seconds * 1000;
}

function isGoldMock(): boolean {
  return (process.env.MARKET_DATA_PROVIDER ?? "").trim().toLowerCase() === "mock";
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "Mozilla/5.0 (compatible; PantauDuit/1.0)",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`Penyedia emas merespons ${response.status}`);
  return (await response.json()) as T;
}

export function goldPerGramFromUsd(pricePerOunceUsd: number, usdIdr: number): number {
  return Math.round(((pricePerOunceUsd * usdIdr) / GRAMS_PER_TROY_OUNCE) * 100) / 100;
}

export function mockGoldQuote(): GoldQuote {
  return {
    price_per_gram: 1_450_000,
    price_per_ounce_usd: 2_819.4,
    usd_idr: 16_000,
    previous_close_per_gram: 1_438_500,
    fetched_at: new Date().toISOString(),
    source: "mock",
    delayed: false,
    provider: "mock",
  };
}

async function fetchGoldQuoteRaw(): Promise<GoldQuote> {
  const goldSpotUrl = process.env.GOLD_API_URL || "https://api.gold-api.com/price/XAU";
  const fxUrl = process.env.FX_API_URL || "https://open.er-api.com/v6/latest/USD";

  const [spotResult, fxResult, goldChartResult, fxChartResult] = await Promise.allSettled([
    fetchJson<GoldApiResponse>(goldSpotUrl),
    fetchJson<ErApiResponse>(fxUrl),
    fetchYahooChart("GC=F", "5d"),
    fetchYahooChart("IDR=X", "5d"),
  ]);

  let pricePerOunceUsd: number | null = null;
  let fetchedAt: string | null = null;
  let goldPreviousUsd: number | null = null;

  if (spotResult.status === "fulfilled" && typeof spotResult.value.price === "number" && spotResult.value.price > 0) {
    pricePerOunceUsd = spotResult.value.price;
    if (typeof spotResult.value.updatedAt === "string") fetchedAt = spotResult.value.updatedAt;
  }
  if (goldChartResult.status === "fulfilled") {
    const numbers = extractYahooQuoteNumbers(goldChartResult.value);
    if (pricePerOunceUsd === null) {
      pricePerOunceUsd = numbers.price;
      fetchedAt = numbers.fetchedAt;
    }
    goldPreviousUsd = numbers.previousClose;
  }

  let usdIdr: number | null = null;
  let fxPrevious: number | null = null;

  if (fxResult.status === "fulfilled" && typeof fxResult.value.rates?.IDR === "number" && fxResult.value.rates.IDR > 0) {
    usdIdr = fxResult.value.rates.IDR;
  }
  if (fxChartResult.status === "fulfilled") {
    const numbers = extractYahooQuoteNumbers(fxChartResult.value);
    if (usdIdr === null) usdIdr = numbers.price;
    fxPrevious = numbers.previousClose;
  }

  if (!pricePerOunceUsd || !usdIdr) {
    throw new Error("Harga emas atau kurs USD/IDR tidak tersedia dari penyedia.");
  }

  const previousClosePerGram =
    goldPreviousUsd && fxPrevious ? goldPerGramFromUsd(goldPreviousUsd, fxPrevious) : null;
  const fromPrimary = spotResult.status === "fulfilled" && fxResult.status === "fulfilled";

  return {
    price_per_gram: goldPerGramFromUsd(pricePerOunceUsd, usdIdr),
    price_per_ounce_usd: Math.round(pricePerOunceUsd * 100) / 100,
    usd_idr: Math.round(usdIdr * 100) / 100,
    previous_close_per_gram: previousClosePerGram,
    fetched_at: fetchedAt ?? new Date().toISOString(),
    source: "provider",
    delayed: false,
    provider: fromPrimary ? "gold-api.com + exchangerate-api.com" : "Yahoo Finance",
  };
}

let goldCache: { quote: GoldQuote; at: number } | null = null;
let goldInflight: Promise<GoldQuote> | null = null;

export async function getGoldQuote(options: { force?: boolean } = {}): Promise<GoldQuote> {
  if (isGoldMock()) return mockGoldQuote();
  const now = Date.now();
  if (!options.force && goldCache && now - goldCache.at < cacheTtlMs()) {
    return goldCache.quote;
  }
  if (goldInflight) return goldInflight;
  const promise = fetchGoldQuoteRaw()
    .then((quote) => {
      goldCache = { quote, at: Date.now() };
      return quote;
    })
    .finally(() => {
      goldInflight = null;
    });
  goldInflight = promise;
  return promise;
}

export function combineGoldHistory(goldBars: PriceBar[], fxBars: PriceBar[]): GoldHistoryPoint[] {
  const goldSorted = [...goldBars].sort((a, b) => a.tradeDate.localeCompare(b.tradeDate));
  const fxSorted = [...fxBars].sort((a, b) => a.tradeDate.localeCompare(b.tradeDate));
  const points: GoldHistoryPoint[] = [];
  let fxIndex = 0;
  let lastFx: number | null = null;
  for (const bar of goldSorted) {
    while (fxIndex < fxSorted.length && (fxSorted[fxIndex]?.tradeDate ?? "") <= bar.tradeDate) {
      const fx = fxSorted[fxIndex]?.close;
      if (typeof fx === "number" && fx > 0) lastFx = fx;
      fxIndex += 1;
    }
    if (!lastFx || bar.close <= 0) continue;
    points.push({ date: bar.tradeDate, close: goldPerGramFromUsd(bar.close, lastFx) });
  }
  return points;
}

const goldHistoryCache = new Map<string, { bars: GoldHistoryPoint[]; at: number }>();
const goldHistoryInflight = new Map<string, Promise<GoldHistoryPoint[]>>();
const GOLD_HISTORY_TTL_MS = 15 * 60 * 1000;

function mockGoldHistory(range: HistoryRange): GoldHistoryPoint[] {
  const days = range === "1M" ? 30 : range === "3M" ? 90 : range === "6M" ? 180 : range === "1Y" ? 365 : 730;
  const today = parseISO(todayISO());
  const bars: GoldHistoryPoint[] = [];
  for (let index = days - 1; index >= 0; index -= 1) {
    const date = format(addDays(today, -index), "yyyy-MM-dd");
    const progress = (days - 1 - index) / Math.max(days - 1, 1);
    const wave = Math.sin((days - 1 - index) / 9) * 18_000;
    bars.push({ date, close: Math.round(1_300_000 + progress * 150_000 + wave) });
  }
  return bars;
}

export async function getGoldHistory(range: HistoryRange): Promise<GoldHistoryPoint[]> {
  if (isGoldMock()) return mockGoldHistory(range);
  const cached = goldHistoryCache.get(range);
  if (cached && Date.now() - cached.at < GOLD_HISTORY_TTL_MS) return cached.bars;
  const existing = goldHistoryInflight.get(range);
  if (existing) return existing;
  const promise = Promise.all([
    fetchYahooChart("GC=F", YAHOO_RANGE_MAP[range]),
    fetchYahooChart("IDR=X", YAHOO_RANGE_MAP[range]),
  ])
    .then(([goldChart, fxChart]) => {
      const bars = combineGoldHistory(parseYahooHistory(goldChart, "GOLD"), parseYahooHistory(fxChart, "USDIDR"));
      if (bars.length === 0) throw new Error("Riwayat harga emas tidak tersedia.");
      goldHistoryCache.set(range, { bars, at: Date.now() });
      return bars;
    })
    .finally(() => {
      goldHistoryInflight.delete(range);
    });
  goldHistoryInflight.set(range, promise);
  return promise;
}

export function isGoldMockMode(): boolean {
  return isGoldMock();
}

export function resetGoldCachesForTests(): void {
  goldCache = null;
  goldInflight = null;
  goldHistoryCache.clear();
  goldHistoryInflight.clear();
}
