import type { SupabaseClient } from "@supabase/supabase-js";
import { createDefaultCategories, createEmptyStore } from "./seed";
import { MASTER_STOCKS } from "./market-data/types";
import {
  mapAssetRow,
  mapAssetValuationRow,
  mapBudgetRow,
  mapCategoryRow,
  mapDividendRow,
  mapGoalContributionRow,
  mapNetWorthSnapshotRow,
  mapPortfolioSnapshotRow,
  mapPortfolioTransactionRow,
  mapProfileRow,
  mapReminderRow,
  mapSavingGoalRow,
  mapStockPriceBarRow,
  mapStockRow,
  mapTransactionRow,
  mapWalletRow,
  mapWatchlistRow,
} from "./supabase/finance-repository";
import type { AppStore, Stock } from "./types";

type Row = Record<string, unknown>;

function isMissingRelationError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; message?: string };
  const code = (err.code ?? "").toUpperCase();
  const message = (err.message ?? "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    message.includes("schema cache") ||
    message.includes("does not exist")
  );
}

function toText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * Memuat data keuangan pengguna dari server untuk bot Telegram dan AI Assistant.
 * Selalu difilter user_id; dipakai bersama service role di webhook dan cron.
 */
export async function loadTelegramStore(supabase: SupabaseClient, userId: string): Promise<AppStore> {
  const [
    profileResult,
    walletsResult,
    categoriesResult,
    transactionsResult,
    assetsResult,
    valuationsResult,
    goalsResult,
    contributionsResult,
    budgetsResult,
    remindersResult,
    portfolioResult,
    watchlistResult,
    dividendsResult,
    netWorthResult,
    portfolioSnapshotsResult,
    stocksResult,
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    supabase.from("wallets").select("*").eq("user_id", userId).order("created_at", { ascending: true }),
    supabase.from("categories").select("*").eq("user_id", userId).order("sort_order", { ascending: true }),
    supabase.from("transactions").select("*").eq("user_id", userId).order("occurred_at", { ascending: false }),
    supabase.from("assets").select("*").eq("user_id", userId).order("created_at", { ascending: true }),
    supabase.from("asset_valuations").select("*").eq("user_id", userId).order("valued_at", { ascending: true }),
    supabase.from("saving_goals").select("*").eq("user_id", userId).order("created_at", { ascending: true }),
    supabase.from("goal_contributions").select("*").eq("user_id", userId).order("contributed_at", { ascending: true }),
    supabase.from("budgets").select("*").eq("user_id", userId).order("created_at", { ascending: true }),
    supabase.from("reminders").select("*").eq("user_id", userId).order("due_date", { ascending: true }),
    supabase.from("portfolio_transactions").select("*").eq("user_id", userId).order("transaction_date", { ascending: true }),
    supabase.from("watchlist").select("*").eq("user_id", userId).order("created_at", { ascending: true }),
    supabase.from("dividends").select("*").eq("user_id", userId).order("payment_date", { ascending: true }),
    supabase.from("net_worth_snapshots").select("*").eq("user_id", userId).order("snapshot_date", { ascending: true }),
    supabase.from("portfolio_snapshots").select("*").eq("user_id", userId).order("snapshot_date", { ascending: true }),
    supabase.from("stocks").select("*").order("symbol", { ascending: true }),
  ]);

  const firstError = [
    profileResult.error,
    walletsResult.error,
    categoriesResult.error,
    transactionsResult.error,
    assetsResult.error,
    valuationsResult.error,
    goalsResult.error,
    contributionsResult.error,
    portfolioResult.error,
    watchlistResult.error,
    dividendsResult.error,
    netWorthResult.error,
    portfolioSnapshotsResult.error,
    stocksResult.error,
  ].find(Boolean);
  if (firstError) throw firstError;

  // Tabel fitur tambahan boleh belum ada jika migrasi terbaru belum dijalankan.
  const softFirstError = [budgetsResult.error, remindersResult.error].find(
    (error) => error && !isMissingRelationError(error),
  );
  if (softFirstError) throw softFirstError;
  const budgetRows = (isMissingRelationError(budgetsResult.error) ? [] : budgetsResult.data ?? []) as Row[];
  const reminderRows = (isMissingRelationError(remindersResult.error) ? [] : remindersResult.data ?? []) as Row[];

  const store = createEmptyStore();
  const profileRow = (profileResult.data ?? null) as Row | null;
  store.profile = mapProfileRow(profileRow ?? { id: userId }, "");
  const categoryRows = (categoriesResult.data ?? []) as Row[];
  store.categories = categoryRows.length > 0 ? categoryRows.map(mapCategoryRow) : createDefaultCategories();
  store.wallets = ((walletsResult.data ?? []) as Row[]).map(mapWalletRow);
  store.transactions = ((transactionsResult.data ?? []) as Row[]).map((row) => mapTransactionRow(row));
  store.assets = ((assetsResult.data ?? []) as Row[]).map(mapAssetRow);
  store.asset_valuations = ((valuationsResult.data ?? []) as Row[]).map(mapAssetValuationRow);
  store.saving_goals = ((goalsResult.data ?? []) as Row[]).map(mapSavingGoalRow);
  store.goal_contributions = ((contributionsResult.data ?? []) as Row[]).map(mapGoalContributionRow);
  store.budgets = budgetRows.map(mapBudgetRow);
  store.reminders = reminderRows.map(mapReminderRow);
  const portfolioRows = (portfolioResult.data ?? []) as Row[];
  const watchlistRows = (watchlistResult.data ?? []) as Row[];
  store.portfolio_transactions = portfolioRows.map(mapPortfolioTransactionRow);
  store.watchlist = watchlistRows.map(mapWatchlistRow);
  store.dividends = ((dividendsResult.data ?? []) as Row[]).map(mapDividendRow);
  store.net_worth_snapshots = ((netWorthResult.data ?? []) as Row[]).map(mapNetWorthSnapshotRow);
  store.portfolio_snapshots = ((portfolioSnapshotsResult.data ?? []) as Row[]).map(mapPortfolioSnapshotRow);

  const mappedStocks = ((stocksResult.data ?? []) as Row[]).map(mapStockRow);
  const mappedSymbols = new Set(mappedStocks.map((stock) => stock.symbol));
  const stocks: Stock[] = [
    ...mappedStocks,
    ...MASTER_STOCKS.filter((stock) => !mappedSymbols.has(stock.symbol)).map((stock) => ({
      symbol: stock.symbol,
      name: stock.name,
      exchange: "IDX",
      sector: stock.sector,
      currency: "IDR" as const,
      last_price: stock.base,
      previous_close: stock.previousClose,
      last_price_at: new Date().toISOString(),
      price_source: "mock" as const,
    })),
  ].sort((a, b) => a.symbol.localeCompare(b.symbol));
  store.stocks = stocks;

  const trackedSymbols = Array.from(
    new Set(
      [
        ...portfolioRows.map((row) => toText(row.symbol).toUpperCase()),
        ...watchlistRows.map((row) => toText(row.symbol).toUpperCase()),
      ].filter(Boolean),
    ),
  );
  if (trackedSymbols.length > 0) {
    const { data, error } = await supabase
      .from("stock_price_history")
      .select("*")
      .in("symbol", trackedSymbols)
      .order("trade_date", { ascending: true });
    if (error) throw error;
    store.stock_price_history = ((data ?? []) as Row[]).map(mapStockPriceBarRow);
  }

  return store;
}
