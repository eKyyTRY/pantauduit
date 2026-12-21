import {
  MASTER_SYMBOLS,
  type HistoryRange,
  type MarketDataProvider,
  type PriceBar,
  type Quote,
} from "./types";
import { MockMarketDataProvider } from "./mock-provider";
import { YahooMarketDataProvider } from "./yahoo";

const MAX_BATCH = 50;
const PROVIDER_TIMEOUT_MS = 8_000;
const FAILURE_THRESHOLD = 3;
const CIRCUIT_OPEN_MS = 5 * 60 * 1000;
const HISTORY_TTL_MS = 15 * 60 * 1000;

function cacheTtlMs(): number {
  const raw = Number(process.env.MARKET_DATA_CACHE_TTL_SECONDS ?? 300);
  const seconds = Number.isFinite(raw) && raw >= 0 ? raw : 300;
  return seconds * 1000;
}

interface ProviderQuoteResponse {
  symbol?: string;
  price?: number;
  previous_close?: number;
  previousClose?: number;
  fetched_at?: string;
  delayed?: boolean;
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  return fetch(url, { ...init, signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS) });
}

export class RealMarketDataProvider implements MarketDataProvider {
  readonly name = "provider";
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(apiKey: string, baseUrl: string) {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  private async request(symbol: string): Promise<Quote> {
    const url = `${this.baseUrl}/quote?symbol=${encodeURIComponent(symbol)}`;
    const init: RequestInit = {
      headers: { Authorization: `Bearer ${this.apiKey}`, Accept: "application/json" },
      cache: "no-store",
    };
    let response: Response;
    try {
      response = await fetchWithTimeout(url, init);
      if (response.status >= 500) {
        response = await fetchWithTimeout(url, init);
      }
    } catch {
      response = await fetchWithTimeout(url, init);
    }
    if (!response.ok) throw new Error(`Provider merespons ${response.status}`);
    const json = (await response.json()) as ProviderQuoteResponse;
    const previousClose = json.previous_close ?? json.previousClose;
    if (typeof json.price !== "number" || typeof previousClose !== "number") {
      throw new Error("Format respons provider tidak dikenali");
    }
    const change = json.price - previousClose;
    return {
      symbol: symbol.toUpperCase(),
      price: json.price,
      previousClose,
      change,
      changePct: previousClose > 0 ? (change / previousClose) * 100 : 0,
      currency: "IDR",
      source: "provider",
      fetchedAt: json.fetched_at ?? new Date().toISOString(),
      delayed: Boolean(json.delayed),
    };
  }

  async getQuote(symbol: string): Promise<Quote> {
    return this.request(symbol);
  }

  async getQuotes(symbols: string[]): Promise<Quote[]> {
    const unique = Array.from(new Set(symbols.map((symbol) => symbol.toUpperCase()))).slice(0, MAX_BATCH);
    return Promise.all(unique.map((symbol) => this.request(symbol)));
  }

  async getHistory(): Promise<never> {
    throw new Error("Riwayat harga dari provider belum dikonfigurasi untuk adapter ini.");
  }
}

let consecutiveFailures = 0;
let circuitOpenUntil = 0;
const inflight = new Map<string, Promise<Quote | null>>();
const quoteCache = new Map<string, { quote: Quote; at: number }>();
const historyCache = new Map<string, { bars: PriceBar[]; at: number }>();
const historyInflight = new Map<string, Promise<PriceBar[]>>();

export type MarketDataSource = "mock" | "yahoo" | "provider";

export function getMarketDataSource(): MarketDataSource {
  return getProvider().name as MarketDataSource;
}

export function getProvider(): MarketDataProvider {
  const providerName = (process.env.MARKET_DATA_PROVIDER ?? "").trim().toLowerCase();
  if (providerName === "mock") return new MockMarketDataProvider();
  const apiKey = process.env.MARKET_DATA_API_KEY;
  const baseUrl = process.env.MARKET_DATA_BASE_URL;
  if (providerName === "provider" && apiKey && baseUrl) {
    return new RealMarketDataProvider(apiKey, baseUrl);
  }
  return new YahooMarketDataProvider();
}

export function isMockMarketData(): boolean {
  return getProvider().name === "mock";
}

export interface RefreshResult {
  quotes: Quote[];
  source: "mock" | "provider";
  skipped: boolean;
  errors: string[];
}

export async function refreshQuotes(symbols: string[], options: { force?: boolean } = {}): Promise<RefreshResult> {
  const unique = Array.from(new Set(symbols.map((symbol) => symbol.trim().toUpperCase()).filter(Boolean))).slice(0, MAX_BATCH);
  const provider = getProvider();
  const source: "mock" | "provider" = provider.name === "mock" ? "mock" : "provider";
  const now = Date.now();

  if (provider.name !== "mock" && now < circuitOpenUntil) {
    return { quotes: [], source, skipped: true, errors: ["Circuit breaker terbuka: provider dilewati sementara."] };
  }

  const errors: string[] = [];
  const results = await Promise.all(
    unique.map(async (symbol) => {
      if (provider.name !== "mock" && !options.force) {
        const cached = quoteCache.get(symbol);
        if (cached && now - cached.at < cacheTtlMs()) return cached.quote;
      }
      const existing = inflight.get(symbol);
      if (existing) return existing;
      const promise = provider
        .getQuote(symbol)
        .then((quote) => {
          consecutiveFailures = 0;
          if (provider.name !== "mock") quoteCache.set(symbol, { quote, at: Date.now() });
          return quote;
        })
        .catch((error: unknown) => {
          if (provider.name !== "mock") {
            consecutiveFailures += 1;
            if (consecutiveFailures >= FAILURE_THRESHOLD) {
              circuitOpenUntil = Date.now() + CIRCUIT_OPEN_MS;
              consecutiveFailures = 0;
            }
          }
          errors.push(`${symbol}: ${error instanceof Error ? error.message : "gagal mengambil harga"}`);
          return null;
        })
        .finally(() => {
          inflight.delete(symbol);
        });
      inflight.set(symbol, promise);
      return promise;
    }),
  );

  return {
    quotes: results.filter((quote): quote is Quote => quote !== null),
    source,
    skipped: false,
    errors,
  };
}

export async function fetchHistory(symbol: string, range: HistoryRange): Promise<PriceBar[]> {
  const clean = symbol.trim().toUpperCase();
  const provider = getProvider();
  if (provider.name === "mock") return provider.getHistory(clean, range);
  if (Date.now() < circuitOpenUntil) {
    throw new Error("Penyedia data pasar sedang gangguan. Coba lagi beberapa saat.");
  }
  const key = `${clean}:${range}`;
  const cached = historyCache.get(key);
  if (cached && Date.now() - cached.at < HISTORY_TTL_MS) return cached.bars;
  const existing = historyInflight.get(key);
  if (existing) return existing;
  const promise = provider
    .getHistory(clean, range)
    .then((bars) => {
      historyCache.set(key, { bars, at: Date.now() });
      return bars;
    })
    .finally(() => {
      historyInflight.delete(key);
    });
  historyInflight.set(key, promise);
  return promise;
}

export function resetCircuitBreakerForTests(): void {
  consecutiveFailures = 0;
  circuitOpenUntil = 0;
  inflight.clear();
  quoteCache.clear();
  historyCache.clear();
  historyInflight.clear();
}

export { MASTER_SYMBOLS };
