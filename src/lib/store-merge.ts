import type { AppStore, Stock, StockPriceBar } from "./types";

function timeValue(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Data pasar (harga saham & emas) adalah state global sementara di klien.
 * Saat store pengguna diambil ulang dari cloud, pertahankan kutipan pasar
 * yang lebih baru agar harga tidak mundur ke nilai database yang lama.
 */
export function mergeRemoteStore(remote: AppStore, current: AppStore): AppStore {
  const currentStocks = new Map(current.stocks.map((stock) => [stock.symbol, stock]));
  const stocks: Stock[] = remote.stocks.map((stock) => {
    const existing = currentStocks.get(stock.symbol);
    if (
      existing &&
      existing.last_price > 0 &&
      timeValue(existing.last_price_at) > timeValue(stock.last_price_at)
    ) {
      return existing;
    }
    return stock;
  });
  const history = new Map<string, StockPriceBar>();
  for (const bar of remote.stock_price_history) {
    history.set(`${bar.symbol}:${bar.trade_date}`, bar);
  }
  for (const bar of current.stock_price_history) {
    history.set(`${bar.symbol}:${bar.trade_date}`, bar);
  }
  return {
    ...remote,
    stocks,
    stock_price_history: Array.from(history.values()),
    gold_price: current.gold_price ?? remote.gold_price,
  };
}
