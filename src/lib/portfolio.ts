import Decimal from "decimal.js";
import type {
  AppStore,
  Holding,
  PortfolioSummary,
  PortfolioTransaction,
  Stock,
} from "./types";
import { datePart, todayISO } from "./format";

const D = (value: number | string | Decimal) => new Decimal(value);
const round = (value: Decimal) => value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
const roundPct = (value: Decimal) => value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber();

function jakartaParts(date: Date): { weekday: string; hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return {
    weekday: pick("weekday"),
    hour: Number(pick("hour")),
    minute: Number(pick("minute")),
  };
}

export function isMarketHours(date: Date = new Date()): boolean {
  const { weekday, hour, minute } = jakartaParts(date);
  if (weekday === "Sat" || weekday === "Sun") return false;
  const minutes = hour * 60 + minute;
  return minutes >= 9 * 60 && minutes <= 16 * 60;
}

export function isQuoteStale(stock: Stock, now: Date = new Date()): boolean {
  if (!stock.last_price_at) return true;
  const last = new Date(stock.last_price_at).getTime();
  if (Number.isNaN(last)) return true;
  const ageMinutes = (now.getTime() - last) / 60000;
  const threshold = isMarketHours(now) ? 15 : 30;
  return ageMinutes > threshold;
}

export function sortPortfolioTransactions(
  transactions: PortfolioTransaction[],
): PortfolioTransaction[] {
  return [...transactions].sort((a, b) => {
    const dateCompare = datePart(a.transaction_date).localeCompare(datePart(b.transaction_date));
    if (dateCompare !== 0) return dateCompare;
    return a.created_at.localeCompare(b.created_at);
  });
}

export function calculatePortfolio(store: AppStore): PortfolioSummary {
  const stockMap = new Map(store.stocks.map((stock) => [stock.symbol, stock]));
  const grouped = new Map<string, PortfolioTransaction[]>();
  for (const tx of store.portfolio_transactions) {
    const list = grouped.get(tx.symbol) ?? [];
    list.push(tx);
    grouped.set(tx.symbol, list);
  }

  const holdings: Holding[] = [];
  let totalRealized = D(0);
  let totalDividends = D(0);

  for (const [symbol, rawTransactions] of grouped.entries()) {
    const transactions = sortPortfolioTransactions(rawTransactions);
    let lots = D(0);
    let avgCost = D(0);
    let realized = D(0);

    for (const tx of transactions) {
      const txLots = D(tx.lots);
      const price = D(tx.price_per_share);
      const fee = D(tx.fee ?? 0);
      if (tx.type === "buy") {
        const oldShares = lots.mul(100);
        const newShares = txLots.mul(100);
        const totalCost = oldShares.mul(avgCost).plus(newShares.mul(price)).plus(fee);
        lots = lots.plus(txLots);
        avgCost = lots.gt(0) ? totalCost.div(lots.mul(100)) : D(0);
      } else {
        if (txLots.gt(lots)) {
          throw new Error(`Jual ${symbol} melebihi lots tersedia`);
        }
        realized = realized.plus(price.minus(avgCost).mul(txLots).mul(100)).minus(fee);
        lots = lots.minus(txLots);
        if (lots.eq(0)) avgCost = D(0);
      }
    }

    totalRealized = totalRealized.plus(realized);
    const dividends = store.dividends
      .filter((d) => d.symbol === symbol)
      .reduce((sum, d) => sum.plus(D(d.amount)), D(0));
    totalDividends = totalDividends.plus(dividends);

    if (lots.lte(0)) continue;

    const stock = stockMap.get(symbol);
    const shares = lots.mul(100);
    const costBasis = shares.mul(avgCost);
    let price: Decimal | null = null;
    let priceSource: Holding["price_source"] = "cost_basis";
    let lastPrice: number | null = null;

    if (stock?.last_price != null && stock.last_price > 0) {
      price = D(stock.last_price);
      lastPrice = stock.last_price;
      priceSource = stock.price_source;
    } else if (stock?.previous_close != null && stock.previous_close > 0) {
      price = D(stock.previous_close);
      lastPrice = stock.previous_close;
      priceSource = "previous_close";
    }

    const marketValue = price ? shares.mul(price) : costBasis;
    const unrealized = marketValue.minus(costBasis);
    const unrealizedPct = costBasis.gt(0) ? roundPct(unrealized.div(costBasis).mul(100)) : null;

    holdings.push({
      symbol,
      name: stock?.name ?? symbol,
      lots: lots.toNumber(),
      avg_cost_per_share: round(avgCost),
      cost_basis: round(costBasis),
      last_price: lastPrice,
      market_value: round(marketValue),
      unrealized_pl: round(unrealized),
      unrealized_pl_pct: unrealizedPct,
      realized_pl: round(realized),
      dividends_total: round(dividends),
      weight_pct: 0,
      price_stale: priceSource === "cost_basis" ? true : stock ? isQuoteStale(stock) : true,
      price_source: priceSource,
    });
  }

  const totalMarket = holdings.reduce((sum, h) => sum.plus(D(h.market_value ?? 0)), D(0));
  const totalCost = holdings.reduce((sum, h) => sum.plus(D(h.cost_basis)), D(0));
  const totalUnrealized = totalMarket.minus(totalCost);
  const totalUnrealizedPct = totalCost.gt(0)
    ? roundPct(totalUnrealized.div(totalCost).mul(100))
    : 0;

  for (const holding of holdings) {
    holding.weight_pct = totalMarket.gt(0) && holding.market_value !== null
      ? roundPct(D(holding.market_value).div(totalMarket).mul(100))
      : 0;
  }

  let dailyChange = D(0);
  for (const holding of holdings) {
    const stock = stockMap.get(holding.symbol);
    if (stock && holding.price_source === stock.price_source && stock.previous_close > 0) {
      dailyChange = dailyChange.plus(
        D(holding.lots).mul(100).mul(D(stock.last_price).minus(stock.previous_close)),
      );
    }
  }
  const previousMarket = totalMarket.minus(dailyChange);
  const dailyChangePct = previousMarket.gt(0)
    ? roundPct(dailyChange.div(previousMarket).mul(100))
    : 0;

  holdings.sort((a, b) => (b.market_value ?? 0) - (a.market_value ?? 0));

  return {
    holdings,
    market_value: round(totalMarket),
    cost_basis: round(totalCost),
    unrealized_pl: round(totalUnrealized),
    unrealized_pl_pct: totalUnrealizedPct,
    realized_pl: round(totalRealized),
    dividends_total: round(totalDividends),
    total_return: round(totalUnrealized.plus(totalRealized).plus(totalDividends)),
    daily_change: round(dailyChange),
    daily_change_pct: dailyChangePct,
    has_missing_price: holdings.some((h) => h.price_source === "cost_basis"),
  };
}

export function getStockPriceChange(stock: Stock): { change: number; pct: number } {
  const change = stock.last_price - stock.previous_close;
  const pct = stock.previous_close > 0 ? (change / stock.previous_close) * 100 : 0;
  return { change, pct };
}

export function validatePortfolio(
  store: AppStore,
  transactions: PortfolioTransaction[],
): { ok: true } | { ok: false; error: string } {
  try {
    calculatePortfolio({ ...store, portfolio_transactions: transactions });
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Transaksi portofolio tidak valid",
    };
  }
}

export interface PortfolioSimulation {
  symbol: string;
  available_lots: number;
  current_lots: number;
  current_avg_cost: number;
  avg_cost_after: number | null;
  realized_pl_estimate: number | null;
  cost_estimate: number;
}

export function simulatePortfolioTransaction(
  store: AppStore,
  input: {
    symbol: string;
    type: "buy" | "sell";
    lots: number;
    price_per_share: number;
    fee: number;
  },
): PortfolioSimulation {
  const holding = calculatePortfolio(store).holdings.find((h) => h.symbol === input.symbol);
  const currentLots = D(holding?.lots ?? 0);
  const currentAvg = D(holding?.avg_cost_per_share ?? 0);
  const lots = D(Math.max(input.lots || 0, 0));
  const price = D(Math.max(input.price_per_share || 0, 0));
  const fee = D(Math.max(input.fee || 0, 0));

  if (input.type === "buy") {
    const oldShares = currentLots.mul(100);
    const newShares = lots.mul(100);
    const totalCost = oldShares.mul(currentAvg).plus(newShares.mul(price)).plus(fee);
    const totalShares = oldShares.plus(newShares);
    return {
      symbol: input.symbol,
      available_lots: currentLots.toNumber(),
      current_lots: currentLots.toNumber(),
      current_avg_cost: round(currentAvg),
      avg_cost_after: totalShares.gt(0) ? round(totalCost.div(totalShares)) : null,
      realized_pl_estimate: null,
      cost_estimate: round(newShares.mul(price).plus(fee)),
    };
  }

  const realized = price.minus(currentAvg).mul(lots).mul(100).minus(fee);
  return {
    symbol: input.symbol,
    available_lots: currentLots.toNumber(),
    current_lots: currentLots.toNumber(),
    current_avg_cost: round(currentAvg),
    avg_cost_after: null,
    realized_pl_estimate: round(realized),
    cost_estimate: round(lots.mul(price).mul(100)),
  };
}

export function getPortfolioSnapshotToday(store: AppStore) {
  const portfolio = calculatePortfolio(store);
  return {
    snapshot_date: todayISO(),
    market_value: portfolio.market_value,
    cost_basis: portfolio.cost_basis,
    unrealized_pl: portfolio.unrealized_pl,
  };
}
