import type { HistoryRange, MarketDataProvider, PriceBar, Quote } from "./types";

const DEFAULT_BASE_URL = "https://query1.finance.yahoo.com";
const PROVIDER_TIMEOUT_MS = 8_000;

export const YAHOO_RANGE_MAP: Record<HistoryRange, string> = {
  "1M": "1mo",
  "3M": "3mo",
  "6M": "6mo",
  "1Y": "1y",
  ALL: "5y",
};

export interface YahooChartMeta {
  currency?: string;
  symbol?: string;
  regularMarketPrice?: number;
  chartPreviousClose?: number;
  previousClose?: number;
  regularMarketTime?: number;
  exchangeName?: string;
}

export interface YahooChartResult {
  meta?: YahooChartMeta;
  timestamp?: number[];
  indicators?: { quote?: Array<{ close?: Array<number | null> }> };
}

interface YahooChartEnvelope {
  chart?: {
    result?: YahooChartResult[] | null;
    error?: { code?: string; description?: string } | null;
  };
}

function yahooBaseUrl(): string {
  return (process.env.YAHOO_FINANCE_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, "");
}

export function toYahooSymbol(symbol: string): string {
  const clean = symbol.trim().toUpperCase();
  if (!clean) return clean;
  if (/[.^=]/.test(clean)) return clean;
  return `${clean}.JK`;
}

async function fetchWithTimeout(url: string): Promise<Response> {
  return fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; PantauDuit/1.0)",
      Accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });
}

export async function fetchYahooChart(yahooSymbol: string, range: string): Promise<YahooChartResult> {
  const url = `${yahooBaseUrl()}/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1d&range=${encodeURIComponent(range)}`;
  let response: Response;
  try {
    response = await fetchWithTimeout(url);
    if (response.status >= 500) response = await fetchWithTimeout(url);
  } catch {
    response = await fetchWithTimeout(url);
  }
  if (!response.ok) throw new Error(`Yahoo Finance merespons ${response.status}`);
  const json = (await response.json()) as YahooChartEnvelope;
  const result = json.chart?.result?.[0];
  if (!result || !result.meta) {
    throw new Error(json.chart?.error?.description || "Respons Yahoo Finance tidak dikenali");
  }
  return result;
}

function validCloses(result: YahooChartResult): Array<{ time: number; close: number }> {
  const timestamps = result.timestamp ?? [];
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  const points: Array<{ time: number; close: number }> = [];
  for (let index = 0; index < timestamps.length; index += 1) {
    const time = timestamps[index];
    const close = closes[index];
    if (typeof time === "number" && typeof close === "number" && Number.isFinite(close) && close > 0) {
      points.push({ time, close });
    }
  }
  return points;
}

export interface YahooQuoteNumbers {
  price: number;
  previousClose: number;
  fetchedAt: string;
}

export function extractYahooQuoteNumbers(result: YahooChartResult): YahooQuoteNumbers {
  const meta = result.meta ?? {};
  const points = validCloses(result);
  const price =
    typeof meta.regularMarketPrice === "number" && meta.regularMarketPrice > 0
      ? meta.regularMarketPrice
      : points[points.length - 1]?.close;
  if (price === undefined) throw new Error("Harga dari Yahoo Finance tidak tersedia");

  let previousClose: number | undefined;
  if (points.length >= 2) previousClose = points[points.length - 2]?.close;
  if ((previousClose === undefined || previousClose <= 0) && typeof meta.chartPreviousClose === "number" && meta.chartPreviousClose > 0) {
    previousClose = meta.chartPreviousClose;
  }
  if (previousClose === undefined || previousClose <= 0) previousClose = price;

  const fetchedAt =
    typeof meta.regularMarketTime === "number" && meta.regularMarketTime > 0
      ? new Date(meta.regularMarketTime * 1000).toISOString()
      : new Date().toISOString();

  return { price, previousClose, fetchedAt };
}

export function parseYahooQuote(result: YahooChartResult, symbol: string): Quote {
  const numbers = extractYahooQuoteNumbers(result);
  const change = numbers.price - numbers.previousClose;
  return {
    symbol: symbol.toUpperCase(),
    price: numbers.price,
    previousClose: numbers.previousClose,
    change,
    changePct: numbers.previousClose > 0 ? (change / numbers.previousClose) * 100 : 0,
    currency: "IDR",
    source: "provider",
    fetchedAt: numbers.fetchedAt,
    delayed: false,
  };
}

function jakartaDate(epochSeconds: number): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(epochSeconds * 1000));
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")}`;
}

export function parseYahooHistory(result: YahooChartResult, symbol: string): PriceBar[] {
  const byDate = new Map<string, number>();
  for (const point of validCloses(result)) {
    byDate.set(jakartaDate(point.time), point.close);
  }
  return Array.from(byDate.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([tradeDate, close]) => ({
      symbol: symbol.toUpperCase(),
      tradeDate,
      close,
      source: "provider" as const,
    }));
}

export class YahooMarketDataProvider implements MarketDataProvider {
  readonly name = "yahoo";

  async getQuote(symbol: string): Promise<Quote> {
    const clean = symbol.trim().toUpperCase();
    const result = await fetchYahooChart(toYahooSymbol(clean), "5d");
    return parseYahooQuote(result, clean);
  }

  async getQuotes(symbols: string[]): Promise<Quote[]> {
    return Promise.all(symbols.map((symbol) => this.getQuote(symbol)));
  }

  async getHistory(symbol: string, range: HistoryRange): Promise<PriceBar[]> {
    const clean = symbol.trim().toUpperCase();
    const result = await fetchYahooChart(toYahooSymbol(clean), YAHOO_RANGE_MAP[range]);
    return parseYahooHistory(result, clean);
  }
}
