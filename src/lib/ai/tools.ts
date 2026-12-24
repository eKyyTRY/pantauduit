import type { AppStore } from "../types";
import {
  D,
  getAllGoalProgress,
  getBudgetProgress,
  getCashflowSeries,
  getCategoryBreakdown,
  getCategoryBreakdownForRange,
  getCategoryName,
  getGoalProgress,
  getNetWorthBreakdown,
  getNetWorthHistory,
  getRangeSummary,
  getSpendingAnomalies,
  getTopTransactions,
  getWalletName,
  getWalletTotal,
  roundMoney,
  roundPct,
} from "../finance";
import {
  daysUntilReminder,
  getUpcomingReminders,
  nextReminderDue,
  reminderStatusLabel,
} from "../reminders";
import { calculatePortfolio } from "../portfolio";
import {
  currentYearMonth,
  datePart,
  formatDateID,
  formatMonthYear,
  monthRange,
  shiftYearMonth,
  todayISO,
} from "../format";

export interface ToolEnvelope<T = unknown> {
  period: string;
  currency: "IDR";
  source: string;
  generated_at: string;
  data: T;
}

function envelope<T>(period: string, data: T): ToolEnvelope<T> {
  return {
    period,
    currency: "IDR",
    source: "Data PantauDuit milik pengguna",
    generated_at: new Date().toISOString(),
    data,
  };
}

export interface MonthBounds {
  year: number;
  month: number;
  start: string;
  end: string;
  effectiveEnd: string;
  label: string;
  prevLabel: string;
}

export function currentMonthBounds(): MonthBounds {
  const { year, month } = currentYearMonth();
  const range = monthRange(year, month);
  const today = todayISO();
  const effectiveEnd = range.end > today ? today : range.end;
  const prev = shiftYearMonth(year, month, -1);
  return {
    year,
    month,
    start: range.start,
    end: range.end,
    effectiveEnd,
    label: `${formatDateID(range.start)} s.d. ${formatDateID(effectiveEnd)}`,
    prevLabel: formatMonthYear(prev.year, prev.month),
  };
}

export function sanitizeStoreForAi(store: AppStore): AppStore {
  return {
    is_demo: store.is_demo,
    profile: {
      id: "anon",
      full_name: "Pengguna",
      email: "",
      phone: "",
      currency: store.profile.currency,
      timezone: store.profile.timezone,
      locale: store.profile.locale,
      hide_balances: false,
      onboarding_completed: true,
      avatar_url: null,
    },
    wallets: store.wallets.map((wallet) => ({
      id: wallet.id,
      name: wallet.name,
      type: wallet.type,
      initial_balance: wallet.initial_balance,
      current_balance: wallet.current_balance,
      currency: "IDR",
      color: wallet.color,
      icon: wallet.icon,
      is_default: wallet.is_default,
      is_archived: wallet.is_archived,
      created_at: wallet.created_at,
    })),
    categories: store.categories.map((category) => ({ ...category })),
    transactions: store.transactions.map((tx) => ({
      id: tx.id,
      type: tx.type,
      amount: tx.amount,
      occurred_at: tx.occurred_at,
      category_id: tx.category_id,
      wallet_id: tx.wallet_id,
      to_wallet_id: tx.to_wallet_id,
      description: "",
      payment_method: tx.payment_method,
      receipt_data_url: null,
      receipt_name: null,
      created_at: tx.created_at,
    })),
    assets: store.assets.map((asset) => ({ ...asset, notes: "" })),
    asset_valuations: store.asset_valuations.map((valuation) => ({ ...valuation, note: "" })),
    saving_goals: store.saving_goals.map((goal) => ({ ...goal, notes: "" })),
    goal_contributions: store.goal_contributions.map((item) => ({ ...item, note: "" })),
    budgets: store.budgets.map((budget) => ({ ...budget })),
    reminders: store.reminders.map((reminder) => ({ ...reminder })),
    telegram_link: null,
    stocks: store.stocks.map((stock) => ({ ...stock })),
    stock_price_history: store.stock_price_history.map((bar) => ({ ...bar })),
    gold_price: store.gold_price ? { ...store.gold_price } : null,
    portfolio_transactions: store.portfolio_transactions.map((tx) => ({ ...tx, note: "" })),
    watchlist: [],
    workspaces: [],
    workspace_members: [],
    workspace_invites: [],
    workspace_wallets: [],
    workspace_categories: [],
    workspace_transactions: [],
    dividends: store.dividends.map((dividend) => ({ ...dividend, note: "" })),
    net_worth_snapshots: store.net_worth_snapshots.map((row) => ({ ...row })),
    portfolio_snapshots: store.portfolio_snapshots.map((row) => ({ ...row })),
    ai_conversations: [],
  };
}

export function getFinancialSummaryTool(store: AppStore): ToolEnvelope {
  const bounds = currentMonthBounds();
  const summary = getRangeSummary(store, bounds.start, bounds.effectiveEnd);
  const netWorth = getNetWorthBreakdown(store);
  return envelope(bounds.label, {
    income: summary.income,
    expense: summary.expense,
    net_cashflow: summary.net,
    saving_rate_pct: summary.saving_rate,
    transaction_count: summary.transaction_count,
    wallets_total: netWorth.wallets,
    assets_total: netWorth.assets,
    portfolio_market_value: netWorth.portfolio,
    net_worth: netWorth.total,
    has_transactions: summary.transaction_count > 0,
  });
}

export function getSpendingByCategoryTool(store: AppStore, limit = 5): ToolEnvelope {
  const bounds = currentMonthBounds();
  const items = getCategoryBreakdown(store, bounds.year, bounds.month, "expense").slice(0, limit);
  return envelope(bounds.label, {
    total_expense: getRangeSummary(store, bounds.start, bounds.effectiveEnd).expense,
    previous_month: bounds.prevLabel,
    categories: items.map((item) => ({
      name: item.name,
      amount: item.amount,
      pct: item.pct,
      previous_amount: item.previous_amount,
      delta_pct: item.delta_pct,
      delta_amount: roundMoney(D(item.amount).minus(item.previous_amount)),
    })),
  });
}

export function getCashflowTrendTool(store: AppStore, months = 6): ToolEnvelope {
  const bounds = currentMonthBounds();
  const series = getCashflowSeries(store, months);
  return envelope(`${months} bulan terakhir s.d. ${bounds.label}`, { months: series });
}

export function getWalletBalancesTool(store: AppStore, includeArchived = false): ToolEnvelope {
  const wallets = store.wallets.filter((wallet) => includeArchived || !wallet.is_archived);
  const total = wallets.reduce((sum, wallet) => sum.plus(D(wallet.current_balance)), D(0));
  return envelope(`Posisi per ${formatDateID(todayISO())}`, {
    total_balance: roundMoney(total),
    wallets: wallets.map((wallet) => ({
      name: wallet.name,
      type: wallet.type,
      balance: wallet.current_balance,
      is_archived: wallet.is_archived,
    })),
  });
}

export function getAssetAllocationTool(store: AppStore): ToolEnvelope {
  const breakdown = getNetWorthBreakdown(store);
  const pct = (value: number) =>
    breakdown.total > 0 ? roundPct(D(value).div(breakdown.total).mul(100)) : 0;
  return envelope(`Posisi per ${formatDateID(todayISO())}`, {
    wallets_total: breakdown.wallets,
    wallets_pct: pct(breakdown.wallets),
    assets_total: breakdown.assets,
    assets_pct: pct(breakdown.assets),
    portfolio_market_value: breakdown.portfolio,
    portfolio_pct: pct(breakdown.portfolio),
    net_worth: breakdown.total,
    non_cash_assets: store.assets.map((asset) => ({
      name: asset.name,
      category: asset.category,
      current_value: asset.current_value,
      purchase_price: asset.purchase_price,
    })),
  });
}

export function getSavingGoalsTool(store: AppStore, goalId?: string): ToolEnvelope {
  const bounds = currentMonthBounds();
  const progressList = goalId
    ? store.saving_goals
        .filter((goal) => goal.id === goalId && goal.status !== "archived")
        .map((goal) => getGoalProgress(store, goal))
    : getAllGoalProgress(store);
  return envelope(`Posisi per ${formatDateID(todayISO())}, kontribusi dihitung s.d. ${bounds.effectiveEnd}`, {
    goals: progressList.map((progress) => ({
      id: progress.goal.id,
      name: progress.goal.name,
      target_amount: progress.goal.target_amount,
      saved: progress.saved,
      remaining: progress.remaining,
      progress_pct: progress.progress_pct,
      deadline: progress.goal.deadline,
      months_left: progress.months_left,
      monthly_needed: progress.monthly_needed,
      avg_monthly_contribution: progress.avg_monthly_contribution,
      projected_months: progress.projected_months,
      status_label: progress.status_label,
      is_late: progress.is_late,
    })),
  });
}

export function simulateSavingGoalTool(store: AppStore, goalId: string, monthlyAmount: number): ToolEnvelope {
  const goal = store.saving_goals.find((item) => item.id === goalId);
  if (!goal) {
    return envelope(`Posisi per ${formatDateID(todayISO())}`, { error: "Target tidak ditemukan." });
  }
  const progress = getGoalProgress(store, goal);
  if (!Number.isFinite(monthlyAmount) || monthlyAmount <= 0) {
    return envelope(`Posisi per ${formatDateID(todayISO())}`, {
      goal: progress.goal.name,
      error: "Nominal bulanan harus lebih dari 0.",
    });
  }
  const monthsNeeded = progress.remaining <= 0 ? 0 : Math.ceil(progress.remaining / monthlyAmount);
  const projected = new Date();
  projected.setDate(projected.getDate() + monthsNeeded * 30);
  const projectedDate = projected.toISOString().slice(0, 10);
  return envelope(`Simulasi per ${formatDateID(todayISO())}`, {
    goal: progress.goal.name,
    remaining: progress.remaining,
    monthly_amount: monthlyAmount,
    months_needed: monthsNeeded,
    projected_date: projectedDate,
    deadline: goal.deadline,
    on_track: projectedDate <= goal.deadline,
  });
}

export function getPortfolioSummaryTool(store: AppStore): ToolEnvelope {
  const summary = calculatePortfolio(store);
  const stockMap = new Map(store.stocks.map((stock) => [stock.symbol, stock]));
  const holdings = summary.holdings.map((holding) => {
    const stock = stockMap.get(holding.symbol);
    return {
      symbol: holding.symbol,
      name: holding.name,
      lots: holding.lots,
      avg_cost_per_share: holding.avg_cost_per_share,
      last_price: holding.last_price,
      market_value: holding.market_value,
      cost_basis: holding.cost_basis,
      unrealized_pl: holding.unrealized_pl,
      unrealized_pl_pct: holding.unrealized_pl_pct,
      realized_pl: holding.realized_pl,
      dividends_total: holding.dividends_total,
      weight_pct: holding.weight_pct,
      price_source: holding.price_source,
      last_price_at: stock?.last_price_at ?? null,
    };
  });
  const ranked = [...summary.holdings].sort((a, b) => (b.unrealized_pl ?? 0) - (a.unrealized_pl ?? 0));
  const gainer = ranked[0] ?? null;
  const loser = ranked.length > 1 ? ranked[ranked.length - 1] : null;
  return envelope(`Posisi per ${formatDateID(todayISO())}`, {
    market_value: summary.market_value,
    cost_basis: summary.cost_basis,
    unrealized_pl: summary.unrealized_pl,
    unrealized_pl_pct: summary.unrealized_pl_pct,
    realized_pl: summary.realized_pl,
    dividends_total: summary.dividends_total,
    total_return: summary.total_return,
    has_missing_price: summary.has_missing_price,
    price_sources: Array.from(new Set(store.stocks.map((stock) => stock.price_source))),
    holdings,
    top_gainer: gainer
      ? {
          symbol: gainer.symbol,
          name: gainer.name,
          unrealized_pl: gainer.unrealized_pl,
          unrealized_pl_pct: gainer.unrealized_pl_pct,
          last_price: gainer.last_price,
          last_price_at: stockMap.get(gainer.symbol)?.last_price_at ?? null,
        }
      : null,
    top_loser: loser
      ? {
          symbol: loser.symbol,
          unrealized_pl: loser.unrealized_pl,
          unrealized_pl_pct: loser.unrealized_pl_pct,
        }
      : null,
  });
}

export function getTopTransactionsTool(
  store: AppStore,
  type: "income" | "expense" = "expense",
  limit = 5,
): ToolEnvelope {
  const bounds = currentMonthBounds();
  const rows = getTopTransactions(store, {
    type,
    start: bounds.start,
    end: bounds.effectiveEnd,
    limit,
  });
  return envelope(bounds.label, {
    type,
    transactions: rows.map((tx) => ({
      date: datePart(tx.occurred_at),
      amount: tx.amount,
      category: getCategoryName(store, tx.category_id),
      wallet: getWalletName(store, tx.wallet_id),
    })),
  });
}

export function getNetWorthHistoryTool(store: AppStore, months = 6): ToolEnvelope {
  const history = getNetWorthHistory(store);
  const today = todayISO();
  const cutoffDate = new Date();
  cutoffDate.setMonth(cutoffDate.getMonth() - months);
  const cutoff = cutoffDate.toISOString().slice(0, 10);
  const filtered = history.filter((row) => row.snapshot_date >= cutoff && row.snapshot_date <= today);
  if (filtered.length === 0) {
    return envelope(`${months} bulan terakhir`, { available: false, snapshots: [], count: 0 });
  }
  const first = filtered[0];
  const last = filtered[filtered.length - 1];
  const delta = roundMoney(D(last.net_worth).minus(first.net_worth));
  const deltaPct = first.net_worth > 0 ? roundPct(D(delta).div(first.net_worth).mul(100)) : null;
  return envelope(`${formatDateID(first.snapshot_date)} s.d. ${formatDateID(last.snapshot_date)}`, {
    available: true,
    count: filtered.length,
    first,
    last,
    delta,
    delta_pct: deltaPct,
    snapshots: filtered.map((row) => ({
      date: row.snapshot_date,
      net_worth: row.net_worth,
      wallets_total: row.wallets_total,
      assets_total: row.assets_total,
      investments_total: row.investments_total,
    })),
  });
}

export function getBudgetStatusTool(store: AppStore): ToolEnvelope {
  const bounds = currentMonthBounds();
  const items = getBudgetProgress(store, bounds.year, bounds.month);
  return envelope(bounds.label, {
    total_budgets: items.length,
    exceeded_count: items.filter((item) => item.status === "exceeded").length,
    warning_count: items.filter((item) => item.status === "warning").length,
    budgets: items.map((item) => ({
      category: item.category_name,
      limit: item.budget.amount,
      spent: item.spent,
      remaining: item.remaining,
      pct: item.pct,
      warn_pct: item.budget.warn_pct,
      status: item.status,
      days_left: item.days_left,
      daily_allowance: item.daily_allowance,
      projected_spend: item.projected_spend,
    })),
  });
}

export function getRemindersTool(store: AppStore): ToolEnvelope {
  const bounds = currentMonthBounds();
  const summary = getRangeSummary(store, bounds.start, bounds.effectiveEnd);
  const walletsTotal = getWalletTotal(store);
  const upcoming = getUpcomingReminders(store);
  const dueSoon = upcoming.filter((item) => item.days_left <= 7);
  const dueSoonTotal = dueSoon.reduce((sum, item) => sum.plus(D(item.reminder.amount ?? 0)), D(0));
  return envelope(`Posisi per ${formatDateID(todayISO())}`, {
    total_active: upcoming.length,
    due_count: upcoming.filter((item) => item.is_due).length,
    due_soon_count: dueSoon.length,
    due_soon_total: roundMoney(dueSoonTotal),
    wallets_total: walletsTotal,
    projected_balance_after_due: roundMoney(D(walletsTotal).minus(dueSoonTotal)),
    monthly: {
      period: bounds.label,
      income: summary.income,
      expense: summary.expense,
      net: summary.net,
      saving_rate_pct: summary.saving_rate,
    },
    reminders: upcoming.slice(0, 15).map((item) => ({
      title: item.reminder.title,
      amount: item.reminder.amount,
      due_date: item.next_due,
      days_left: item.days_left,
      status_label: reminderStatusLabel(item.days_left),
      repeat: item.reminder.repeat,
      is_due: item.is_due,
    })),
  });
}

export function getReminderImpactTool(
  store: AppStore,
  reminder?: AppStore["reminders"][number],
): ToolEnvelope {
  const today = todayISO();
  const bounds = currentMonthBounds();
  const summary = getRangeSummary(store, bounds.start, bounds.effectiveEnd);
  const walletsTotal = getWalletTotal(store);
  const upcoming = getUpcomingReminders(store, today);
  const dueSoon = upcoming.filter((item) => item.days_left <= 7);
  const dueSoonTotal = dueSoon.reduce((sum, item) => sum.plus(D(item.reminder.amount ?? 0)), D(0));
  const focus = reminder ?? upcoming.find((item) => item.is_due)?.reminder ?? upcoming[0]?.reminder ?? null;
  const focusDaysLeft = focus ? daysUntilReminder(focus, today) : null;
  const focusDue = focus ? nextReminderDue(focus, today) : null;
  const budgetsAtRisk = getBudgetProgress(store, bounds.year, bounds.month)
    .filter((item) => item.status !== "safe")
    .slice(0, 3)
    .map((item) => ({
      category: item.category_name,
      pct: item.pct,
      status: item.status,
      remaining: item.remaining,
      limit: item.budget.amount,
      spent: item.spent,
    }));
  return envelope(`Posisi per ${formatDateID(today)}, arus kas ${bounds.label}`, {
    reminder: focus
      ? {
          title: focus.title,
          amount: focus.amount,
          due_date: focusDue,
          days_left: focusDaysLeft,
          status_label: focusDaysLeft === null ? null : reminderStatusLabel(focusDaysLeft),
          repeat: focus.repeat,
        }
      : null,
    active_reminder_count: upcoming.length,
    due_soon_count: dueSoon.length,
    due_soon_total: roundMoney(dueSoonTotal),
    wallets_total: walletsTotal,
    projected_balance_after_due: roundMoney(D(walletsTotal).minus(dueSoonTotal)),
    monthly: {
      period: bounds.label,
      income: summary.income,
      expense: summary.expense,
      net: summary.net,
      saving_rate_pct: summary.saving_rate,
    },
    budgets_at_risk: budgetsAtRisk,
    has_transactions: summary.transaction_count > 0,
  });
}

export function getSpendingAnomalyTool(store: AppStore, anomalyId?: string): ToolEnvelope {
  const bounds = currentMonthBounds();
  const anomalies = getSpendingAnomalies(store);
  const anomaly = anomalyId ? anomalies.find((item) => item.id === anomalyId) : anomalies[0];
  if (!anomaly) return envelope(bounds.label, { available: false });

  const summary = getRangeSummary(store, bounds.start, bounds.effectiveEnd);
  const today = todayISO();
  const dayOfMonth = Number(today.slice(8, 10)) || 1;
  const daysInMonth = new Date(bounds.year, bounds.month, 0).getDate();
  const projectedExpense = roundMoney(D(summary.expense).div(dayOfMonth).mul(daysInMonth));
  const budgets = getBudgetProgress(store, bounds.year, bounds.month);
  const categoryBudget = budgets.find((item) => item.budget.category_id === anomaly.category_id);
  const totalBudget = budgets.find((item) => item.budget.category_id === null);
  const serializeBudget = (item?: (typeof budgets)[number]) =>
    item
      ? {
          limit: item.budget.amount,
          spent: item.spent,
          remaining: item.remaining,
          pct: item.pct,
          status: item.status,
          projected_spend: item.projected_spend,
        }
      : null;

  return envelope(bounds.label, {
    available: true,
    anomaly: {
      id: anomaly.id,
      category_id: anomaly.category_id,
      category: anomaly.category_name,
      current_amount: anomaly.amount,
      previous_3_month_average: anomaly.previous_average,
      delta_amount: anomaly.delta_amount,
      delta_pct: anomaly.delta_pct,
      transaction_count: anomaly.transaction_count,
      largest_transaction: anomaly.largest_transaction,
    },
    monthly: {
      income: summary.income,
      expense: summary.expense,
      net: summary.net,
      saving_rate_pct: summary.saving_rate,
      days_elapsed: dayOfMonth,
      days_in_month: daysInMonth,
      projected_expense: projectedExpense,
    },
    category_budget: serializeBudget(categoryBudget),
    total_budget: serializeBudget(totalBudget),
  });
}

export type AiIntent =
  | "financial_summary"
  | "net_worth"
  | "top_gainer"
  | "top_expense"
  | "saving_goals"
  | "net_worth_history"
  | "category_spike"
  | "cashflow"
  | "wallets"
  | "asset_allocation"
  | "dividends"
  | "portfolio"
  | "budgets"
  | "reminders"
  | "general";

export function detectIntent(message: string): AiIntent {
  const text = message.toLowerCase();
  const has = (pattern: RegExp) => pattern.test(text);

  if (has(/(perkembangan|riwayat|tren|trend).*(aset|kekayaan)|(aset|kekayaan).*(enam|6) bulan|(enam|6) bulan terakhir.*(aset|kekayaan)/)) {
    return "net_worth_history";
  }
  if (has(/(naik|kenaikan|meningkat).*(paling tinggi|tertinggi|paling besar)|kategori.*(naik|meningkat)/)) {
    return "category_spike";
  }
  if (has(/pengeluaran.*(terbesar|paling besar)|transaksi.*(terbesar|paling besar)|habis.*(paling banyak|terbesar)/)) {
    return "top_expense";
  }
  if (has(/(keuntungan|profit|gainer|cuan).*terbesar|saham.*(paling untung|terbaik|terbesar|menguntungkan)|saham apa yang/)) {
    return "top_gainer";
  }
  if (has(/anggaran|budget/)) return "budgets";
  if (has(/pengingat|reminder|jatuh tempo|tagihan|terlambat bayar/)) return "reminders";
  if (has(/dividen/)) return "dividends";
  if (has(/portofolio|saham|investasi saya|watchlist/)) return "portfolio";
  if (has(/target|tabungan|menabung|goal|berapa lama.*(tercapai|selesai)/)) return "saving_goals";
  if (has(/kekayaan|net worth|total aset saya|total harta/)) return "net_worth";
  if (has(/tren|arus kas|cash ?flow/) && !has(/kondisi keuangan/)) return "cashflow";
  if (has(/dompet|saldo/)) return "wallets";
  if (has(/alokasi|komposisi aset|sebaran aset/)) return "asset_allocation";
  if (has(/kondisi keuangan|bulan ini|saving rate|rasio tabungan|pemasukan|pengeluaran/)) {
    return "financial_summary";
  }
  return "general";
}

export function runIntent(store: AppStore, intent: AiIntent): { tool: string; result: ToolEnvelope } {
  switch (intent) {
    case "net_worth":
      return { tool: "get_asset_allocation", result: getAssetAllocationTool(store) };
    case "top_gainer":
      return { tool: "get_portfolio_summary", result: getPortfolioSummaryTool(store) };
    case "top_expense":
      return {
        tool: "get_spending_by_category",
        result: getSpendingByCategoryTool(store, 5),
      };
    case "saving_goals":
      return { tool: "get_saving_goals", result: getSavingGoalsTool(store) };
    case "net_worth_history":
      return { tool: "get_net_worth_history", result: getNetWorthHistoryTool(store, 6) };
    case "category_spike": {
      const bounds = currentMonthBounds();
      const prev = shiftYearMonth(bounds.year, bounds.month, -1);
      const prevRange = monthRange(prev.year, prev.month);
      const items = getCategoryBreakdownForRange(store, bounds.start, bounds.effectiveEnd, "expense", prevRange);
      return {
        tool: "get_spending_by_category",
        result: envelope(bounds.label, {
          previous_month: bounds.prevLabel,
          categories: items.map((item) => ({
            name: item.name,
            amount: item.amount,
            pct: item.pct,
            previous_amount: item.previous_amount,
            delta_pct: item.delta_pct,
            delta_amount: roundMoney(D(item.amount).minus(item.previous_amount)),
          })),
        }),
      };
    }
    case "cashflow":
      return { tool: "get_cashflow_trend", result: getCashflowTrendTool(store, 6) };
    case "wallets":
      return { tool: "get_wallet_balances", result: getWalletBalancesTool(store) };
    case "asset_allocation":
      return { tool: "get_asset_allocation", result: getAssetAllocationTool(store) };
    case "dividends":
      return {
        tool: "get_portfolio_summary",
        result: envelope(`Posisi per ${formatDateID(todayISO())}`, {
          dividends_total: store.dividends.reduce((sum, item) => sum.plus(D(item.amount)), D(0)).toNumber(),
          dividends: store.dividends.map((item) => ({
            symbol: item.symbol,
            amount: item.amount,
            payment_date: item.payment_date,
          })),
        }),
      };
    case "portfolio":
      return { tool: "get_portfolio_summary", result: getPortfolioSummaryTool(store) };
    case "budgets":
      return { tool: "get_budget_status", result: getBudgetStatusTool(store) };
    case "reminders":
      return { tool: "get_upcoming_reminders", result: getRemindersTool(store) };
    case "financial_summary":
    default:
      return { tool: "get_financial_summary", result: getFinancialSummaryTool(store) };
  }
}

export function buildToolContext(store: AppStore, message: string): {
  intent: AiIntent;
  tool: string;
  result: ToolEnvelope;
} {
  const intent = detectIntent(message);
  const { tool, result } = runIntent(store, intent);
  return { intent, tool, result };
}
