import test from "node:test";
import assert from "node:assert/strict";
import { calculatePortfolio, isQuoteStale, simulatePortfolioTransaction } from "../src/lib/portfolio";
import type { PortfolioTransaction, Stock } from "../src/lib/types";
import { makeStore, setStockPrice } from "./helpers";

let seq = 0;
function ptx(input: Partial<PortfolioTransaction> & Pick<PortfolioTransaction, "type" | "lots" | "price_per_share">): PortfolioTransaction {
  seq += 1;
  return {
    id: `ptx-${seq}`,
    symbol: input.symbol ?? "BBCA",
    type: input.type,
    lots: input.lots,
    price_per_share: input.price_per_share,
    fee: input.fee ?? 0,
    transaction_date: input.transaction_date ?? "2026-01-05",
    note: "",
    created_at: input.created_at ?? `2026-01-05T10:00:${String(seq).padStart(2, "0")}+07:00`,
  };
}

test("avg cost dengan fee beli dan unrealized P/L", () => {
  const store = makeStore();
  setStockPrice(store, "BBCA", 9750, 9650);
  store.portfolio_transactions.push(ptx({ type: "buy", lots: 10, price_per_share: 9000, fee: 15_000 }));
  const summary = calculatePortfolio(store);
  assert.equal(summary.holdings.length, 1);
  const holding = summary.holdings[0];
  assert.equal(holding.lots, 10);
  assert.equal(holding.avg_cost_per_share, 9015);
  assert.equal(holding.cost_basis, 9_015_000);
  assert.equal(holding.market_value, 9_750_000);
  assert.equal(holding.unrealized_pl, 735_000);
  assert.equal(summary.has_missing_price, false);
});

test("jual sebagian: realized P/L memakai fee jual dan sisa lots benar", () => {
  const store = makeStore();
  setStockPrice(store, "BBCA", 9750, 9650);
  store.portfolio_transactions.push(ptx({ type: "buy", lots: 10, price_per_share: 9000, fee: 15_000 }));
  store.portfolio_transactions.push(ptx({ type: "sell", lots: 5, price_per_share: 9500, fee: 10_000, transaction_date: "2026-02-01" }));
  store.dividends.push({
    id: "div-1",
    symbol: "BBCA",
    amount: 100_000,
    payment_date: "2026-02-10",
    note: "",
  });
  const summary = calculatePortfolio(store);
  const holding = summary.holdings[0];
  assert.equal(holding.lots, 5);
  assert.equal(holding.avg_cost_per_share, 9015);
  assert.equal(holding.cost_basis, 4_507_500);
  assert.equal(holding.realized_pl, 232_500);
  assert.equal(holding.dividends_total, 100_000);
  assert.equal(holding.market_value, 4_875_000);
  assert.equal(holding.unrealized_pl, 367_500);
  assert.equal(summary.realized_pl, 232_500);
  assert.equal(summary.dividends_total, 100_000);
  assert.equal(summary.total_return, 367_500 + 232_500 + 100_000);
});

test("jual semua lots menghapus holding", () => {
  const store = makeStore();
  setStockPrice(store, "BBCA", 9750, 9650);
  store.portfolio_transactions.push(ptx({ type: "buy", lots: 2, price_per_share: 9000 }));
  store.portfolio_transactions.push(ptx({ type: "sell", lots: 2, price_per_share: 9500, transaction_date: "2026-02-01" }));
  const summary = calculatePortfolio(store);
  assert.equal(summary.holdings.length, 0);
  assert.equal(summary.realized_pl, 100_000);
  assert.equal(summary.market_value, 0);
});

test("jual melebihi lots tersedia ditolak", () => {
  const store = makeStore();
  store.portfolio_transactions.push(ptx({ type: "buy", lots: 2, price_per_share: 9000 }));
  store.portfolio_transactions.push(ptx({ type: "sell", lots: 3, price_per_share: 9500, transaction_date: "2026-02-01" }));
  assert.throws(() => calculatePortfolio(store), /Jual BBCA melebihi lots tersedia/);
});

test("urutan kronologis: beli setelah jual pada tanggal sama tetap dihitung sesuai tanggal", () => {
  const store = makeStore();
  setStockPrice(store, "BBCA", 9000, 9000);
  store.portfolio_transactions.push(ptx({ type: "buy", lots: 5, price_per_share: 9000, transaction_date: "2026-01-10" }));
  store.portfolio_transactions.push(ptx({ type: "sell", lots: 2, price_per_share: 9000, transaction_date: "2026-01-05" }));
  assert.throws(() => calculatePortfolio(store), /melebihi lots tersedia/);
});

test("fallback harga: previous_close lalu biaya perolehan", () => {
  const store = makeStore();
  setStockPrice(store, "BBCA", null, 9500);
  store.portfolio_transactions.push(ptx({ type: "buy", lots: 1, price_per_share: 9000 }));
  let summary = calculatePortfolio(store);
  assert.equal(summary.holdings[0].price_source, "previous_close");
  assert.equal(summary.holdings[0].market_value, 950_000);
  assert.equal(summary.has_missing_price, false);

  setStockPrice(store, "BBCA", null, null);
  summary = calculatePortfolio(store);
  assert.equal(summary.holdings[0].price_source, "cost_basis");
  assert.equal(summary.holdings[0].market_value, 900_000);
  assert.equal(summary.has_missing_price, true);
});

test("simulasi transaksi beli dan jual", () => {
  const store = makeStore();
  setStockPrice(store, "BBCA", 9750, 9650);
  store.portfolio_transactions.push(ptx({ type: "buy", lots: 10, price_per_share: 9000, fee: 0 }));
  const buy = simulatePortfolioTransaction(store, { symbol: "BBCA", type: "buy", lots: 5, price_per_share: 9000, fee: 10_000 });
  assert.equal(buy.available_lots, 10);
  assert.equal(buy.cost_estimate, 4_510_000);
  assert.equal(buy.avg_cost_after, 9006.67);
  assert.equal(buy.realized_pl_estimate, null);

  const sell = simulatePortfolioTransaction(store, { symbol: "BBCA", type: "sell", lots: 5, price_per_share: 9500, fee: 10_000 });
  assert.equal(sell.realized_pl_estimate, 240_000);
  assert.equal(sell.cost_estimate, 4_750_000);
});

test("isQuoteStale memakai ambang jam bursa dan luar jam bursa", () => {
  const stock = {
    symbol: "BBCA",
    name: "BBCA",
    exchange: "IDX",
    sector: "Keuangan",
    currency: "IDR",
    last_price: 9750,
    previous_close: 9650,
    last_price_at: "2026-12-21T01:50:00Z",
    price_source: "mock",
  } as Stock;
  const marketNow = new Date("2026-12-21T03:00:00Z"); // Senin 10:00 WIB
  assert.equal(isQuoteStale(stock, marketNow), true);
  assert.equal(isQuoteStale({ ...stock, last_price_at: "2026-12-21T02:55:00Z" }, marketNow), false);
  const sundayNow = new Date("2026-12-20T03:00:00Z");
  assert.equal(isQuoteStale({ ...stock, last_price_at: "2026-12-20T02:40:00Z" }, sundayNow), false);
  assert.equal(isQuoteStale({ ...stock, last_price_at: "2026-12-20T02:20:00Z" }, sundayNow), true);
});
