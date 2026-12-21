export type HistoryRange = "1M" | "3M" | "6M" | "1Y" | "ALL";

export interface Quote {
  symbol: string;
  price: number;
  previousClose: number;
  change: number;
  changePct: number;
  currency: "IDR";
  source: "mock" | "provider";
  fetchedAt: string;
  delayed: boolean;
}

export interface PriceBar {
  symbol: string;
  tradeDate: string;
  close: number;
  source: "mock" | "provider";
}

export interface MarketDataProvider {
  readonly name: string;
  getQuote(symbol: string): Promise<Quote>;
  getQuotes(symbols: string[]): Promise<Quote[]>;
  getHistory(symbol: string, range: HistoryRange): Promise<PriceBar[]>;
}

import { IDX_STOCKS } from "./idx-stocks";

export interface MasterStock {
  symbol: string;
  name: string;
  sector: string;
  base: number;
  previousClose: number;
}

const KNOWN_PRICES: Record<string, { base: number; previousClose: number }> = {
  BBCA: { base: 9750, previousClose: 9650 },
  BBRI: { base: 4300, previousClose: 4340 },
  BMRI: { base: 6150, previousClose: 6100 },
  TLKM: { base: 3150, previousClose: 3120 },
  ASII: { base: 4850, previousClose: 4800 },
  ANTM: { base: 1720, previousClose: 1690 },
  BBNI: { base: 5100, previousClose: 5050 },
  UNVR: { base: 2100, previousClose: 2120 },
  ICBP: { base: 11250, previousClose: 11200 },
  INDF: { base: 6800, previousClose: 6750 },
};

function hashSymbol(symbol: string): number {
  let value = 2166136261;
  for (let index = 0; index < symbol.length; index += 1) {
    value ^= symbol.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return Math.abs(value);
}

function fallbackPrice(symbol: string): number {
  return Math.max(50, Math.round((100 + (hashSymbol(symbol) % 9_900)) / 5) * 5);
}

export const MASTER_STOCKS: MasterStock[] = IDX_STOCKS.map((stock) => {
  const known = KNOWN_PRICES[stock.symbol];
  const base = known?.base ?? fallbackPrice(stock.symbol);
  return {
    ...stock,
    base,
    previousClose: known?.previousClose ?? base,
  };
});

export const MASTER_SYMBOLS = MASTER_STOCKS.map((stock) => stock.symbol);
