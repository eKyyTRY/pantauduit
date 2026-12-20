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

export const MASTER_STOCKS: Array<{ symbol: string; name: string; sector: string; base: number; previousClose: number }> = [
  { symbol: "BBCA", name: "Bank Central Asia Tbk.", sector: "Keuangan", base: 9750, previousClose: 9650 },
  { symbol: "BBRI", name: "Bank Rakyat Indonesia Tbk.", sector: "Keuangan", base: 4300, previousClose: 4340 },
  { symbol: "BMRI", name: "Bank Mandiri Tbk.", sector: "Keuangan", base: 6150, previousClose: 6100 },
  { symbol: "TLKM", name: "Telkom Indonesia Tbk.", sector: "Telekomunikasi", base: 3150, previousClose: 3120 },
  { symbol: "ASII", name: "Astra International Tbk.", sector: "Industri", base: 4850, previousClose: 4800 },
  { symbol: "ANTM", name: "Aneka Tambang Tbk.", sector: "Material", base: 1720, previousClose: 1690 },
  { symbol: "BBNI", name: "Bank Negara Indonesia Tbk.", sector: "Keuangan", base: 5100, previousClose: 5050 },
  { symbol: "UNVR", name: "Unilever Indonesia Tbk.", sector: "Konsumen", base: 2100, previousClose: 2120 },
  { symbol: "ICBP", name: "Indofood CBP Sukses Makmur Tbk.", sector: "Konsumen", base: 11250, previousClose: 11200 },
  { symbol: "INDF", name: "Indofood Sukses Makmur Tbk.", sector: "Konsumen", base: 6800, previousClose: 6750 },
];

export const MASTER_SYMBOLS = MASTER_STOCKS.map((stock) => stock.symbol);
