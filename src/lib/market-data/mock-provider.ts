import { format, parseISO, subDays } from "date-fns";
import { todayISO } from "../format";
import { MASTER_STOCKS, type HistoryRange, type MarketDataProvider, type PriceBar, type Quote } from "./types";

const BASE_PRICE = new Map(MASTER_STOCKS.map((stock) => [stock.symbol, stock.base]));
const BASE_PREV = new Map(MASTER_STOCKS.map((stock) => [stock.symbol, stock.previousClose]));

function hash(input: string): number {
  let value = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    value ^= input.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return Math.abs(value);
}

function roundTick(value: number): number {
  return Math.max(50, Math.round(value / 5) * 5);
}

function deterministicPrice(symbol: string, date: string): number {
  const base = BASE_PRICE.get(symbol.toUpperCase()) ?? 1000;
  if (date === todayISO()) return base;
  const spread = (hash(`${symbol}:${date}`) % 241) / 10000 - 0.012;
  return roundTick(base * (1 + spread));
}

export class MockMarketDataProvider implements MarketDataProvider {
  readonly name = "mock";

  async getQuote(symbol: string): Promise<Quote> {
    const clean = symbol.trim().toUpperCase();
    const today = todayISO();
    const price = deterministicPrice(clean, today);
    const previousClose = deterministicPrice(clean, format(subDays(parseISO(today), 1), "yyyy-MM-dd"));
    const change = price - previousClose;
    return {
      symbol: clean,
      price,
      previousClose,
      change,
      changePct: previousClose > 0 ? (change / previousClose) * 100 : 0,
      currency: "IDR",
      source: "mock",
      fetchedAt: new Date().toISOString(),
      delayed: false,
    };
  }

  async getQuotes(symbols: string[]): Promise<Quote[]> {
    return Promise.all(symbols.map((symbol) => this.getQuote(symbol)));
  }

  async getHistory(symbol: string, range: HistoryRange): Promise<PriceBar[]> {
    const clean = symbol.trim().toUpperCase();
    const days = range === "1M" ? 30 : range === "3M" ? 90 : range === "6M" ? 180 : range === "1Y" ? 365 : 365;
    const today = parseISO(todayISO());
    const bars: PriceBar[] = [];
    for (let i = days - 1; i >= 0; i -= 1) {
      const date = format(subDays(today, i), "yyyy-MM-dd");
      bars.push({ symbol: clean, tradeDate: date, close: deterministicPrice(clean, date), source: "mock" });
    }
    return bars;
  }
}

export function getMockPreviousClose(symbol: string): number {
  return BASE_PREV.get(symbol.toUpperCase()) ?? 1000;
}
