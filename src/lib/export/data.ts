import { differenceInCalendarDays, format, parseISO, subDays } from "date-fns";
import type { AppStore, CategoryBreakdownItem, MonthlySummary, Transaction } from "../types";
import {
  D,
  getAllGoalProgress,
  getCategoryBreakdownForRange,
  getMonthlySummary,
  getNetWorthBreakdown,
  getRangeSummary,
  roundMoney,
  roundPct,
  transactionsInRange,
} from "../finance";
import { calculatePortfolio } from "../portfolio";
import {
  formatDateID,
  formatMonthYear,
  monthRange,
  todayISO,
} from "../format";
import { WALLET_TYPE_LABELS } from "../validation";

export type ReportKind = "monthly" | "yearly" | "custom";

export interface ReportPeriodInput {
  kind: ReportKind;
  year?: number;
  month?: number;
  start?: string;
  end?: string;
}

export interface ReportMonth {
  year: number;
  month: number;
  label: string;
}

export interface ResolvedPeriod {
  kind: ReportKind;
  start: string;
  end: string;
  label: string;
  fileKey: string;
  comparisonStart: string;
  comparisonEnd: string;
  comparisonLabel: string;
  months: ReportMonth[];
}

export type ResolveResult = { ok: true; period: ResolvedPeriod } | { ok: false; error: string };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function enumerateMonths(start: string, end: string): ReportMonth[] {
  const startDate = parseISO(start);
  const endDate = parseISO(end);
  const months: ReportMonth[] = [];
  let cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
  while (cursor.getTime() <= endDate.getTime()) {
    months.push({
      year: cursor.getFullYear(),
      month: cursor.getMonth() + 1,
      label: formatMonthYear(cursor.getFullYear(), cursor.getMonth() + 1),
    });
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
  }
  return months;
}

export function resolveReportPeriod(input: ReportPeriodInput): ResolveResult {
  const today = todayISO();
  const year = Number(input.year);
  const month = Number(input.month);

  if (input.kind === "monthly") {
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return { ok: false, error: "Tahun laporan tidak valid." };
    if (!Number.isInteger(month) || month < 1 || month > 12) return { ok: false, error: "Bulan laporan tidak valid." };
    const range = monthRange(year, month);
    const prevDate = new Date(year, month - 2, 1);
    const prevYear = prevDate.getFullYear();
    const prevMonth = prevDate.getMonth() + 1;
    const prevRange = monthRange(prevYear, prevMonth);
    return {
      ok: true,
      period: {
        kind: "monthly",
        start: range.start,
        end: range.end,
        label: `Laporan Bulanan ${formatMonthYear(year, month)}`,
        fileKey: `${year}-${pad(month)}`,
        comparisonStart: prevRange.start,
        comparisonEnd: prevRange.end,
        comparisonLabel: formatMonthYear(prevYear, prevMonth),
        months: [{ year, month, label: formatMonthYear(year, month) }],
      },
    };
  }

  if (input.kind === "yearly") {
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return { ok: false, error: "Tahun laporan tidak valid." };
    return {
      ok: true,
      period: {
        kind: "yearly",
        start: `${year}-01-01`,
        end: `${year}-12-31`,
        label: `Laporan Tahunan ${year}`,
        fileKey: `${year}`,
        comparisonStart: `${year - 1}-01-01`,
        comparisonEnd: `${year - 1}-12-31`,
        comparisonLabel: `Tahun ${year - 1}`,
        months: enumerateMonths(`${year}-01-01`, `${year}-12-31`),
      },
    };
  }

  const start = input.start ?? "";
  const end = input.end ?? "";
  if (!DATE_RE.test(start) || !DATE_RE.test(end)) {
    return { ok: false, error: "Tanggal mulai dan akhir wajib diisi dengan format YYYY-MM-DD." };
  }
  const startDate = parseISO(start);
  const endDate = parseISO(end);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return { ok: false, error: "Tanggal tidak valid." };
  }
  if (start > end) return { ok: false, error: "Tanggal mulai tidak boleh setelah tanggal akhir." };
  if (end > today) return { ok: false, error: "Tanggal akhir tidak boleh di masa depan." };
  if (start < "2000-01-01") return { ok: false, error: "Tanggal mulai terlalu lampau." };
  const spanDays = differenceInCalendarDays(endDate, startDate) + 1;
  if (spanDays > 366 * 5) return { ok: false, error: "Rentang kustom maksimal 5 tahun." };
  const prevEndDate = subDays(startDate, 1);
  const prevStartDate = subDays(prevEndDate, spanDays - 1);
  const prevStart = format(prevStartDate, "yyyy-MM-dd");
  const prevEnd = format(prevEndDate, "yyyy-MM-dd");
  return {
    ok: true,
    period: {
      kind: "custom",
      start,
      end,
      label: `Laporan Kustom ${formatDateID(start)} s.d. ${formatDateID(end)}`,
      fileKey: `${start}_${end}`,
      comparisonStart: prevStart,
      comparisonEnd: prevEnd,
      comparisonLabel: `${formatDateID(prevStart)} s.d. ${formatDateID(prevEnd)}`,
      months: enumerateMonths(start, end),
    },
  };
}

export interface ReportWalletRow {
  name: string;
  type_label: string;
  balance: number;
  is_default: boolean;
}

export interface ReportAssetRow {
  name: string;
  category: string;
  purchase_date: string;
  purchase_price: number;
  current_value: number | null;
  gain: number | null;
  gain_pct: number | null;
}

export interface ReportHoldingRow {
  symbol: string;
  name: string;
  lots: number;
  avg_cost_per_share: number;
  last_price: number | null;
  market_value: number | null;
  unrealized_pl: number | null;
  unrealized_pl_pct: number | null;
  dividends_total: number;
}

export interface ReportGoalRow {
  name: string;
  target_amount: number;
  saved: number;
  progress_pct: number;
  deadline: string;
  status_label: string;
}

export interface ReportData {
  generated_at: string;
  timezone: "Asia/Jakarta";
  user_name: string;
  is_demo: boolean;
  period: ResolvedPeriod;
  summary: {
    income: number;
    expense: number;
    net: number;
    saving_rate: number | null;
    transaction_count: number;
    transfer_count: number;
    wallets_total: number;
    assets_total: number;
    portfolio_market_value: number;
    net_worth: number;
    previous_income: number;
    previous_expense: number;
    income_delta_pct: number | null;
    expense_delta_pct: number | null;
  };
  income_categories: CategoryBreakdownItem[];
  expense_categories: CategoryBreakdownItem[];
  wallets: ReportWalletRow[];
  assets: ReportAssetRow[];
  portfolio: {
    holdings: ReportHoldingRow[];
    market_value: number;
    cost_basis: number;
    unrealized_pl: number;
    unrealized_pl_pct: number;
    realized_pl: number;
    dividends_total: number;
    total_return: number;
  };
  goals: ReportGoalRow[];
  monthly: MonthlySummary[];
  transactions: Transaction[];
}

export function buildReportData(store: AppStore, period: ResolvedPeriod): ReportData {
  const range = getRangeSummary(store, period.start, period.end);
  const previous = getRangeSummary(store, period.comparisonStart, period.comparisonEnd);
  const netWorth = getNetWorthBreakdown(store);
  const portfolio = calculatePortfolio(store);
  const transactions = transactionsInRange(store, period.start, period.end).sort((a, b) => {
    const dateCompare = a.occurred_at.localeCompare(b.occurred_at);
    return dateCompare !== 0 ? dateCompare : a.created_at.localeCompare(b.created_at);
  });
  const delta = (cur: number, prev: number) =>
    prev > 0 ? roundPct(D(cur).minus(prev).div(prev).mul(100)) : null;

  return {
    generated_at: new Date().toISOString(),
    timezone: "Asia/Jakarta",
    user_name: store.profile.full_name,
    is_demo: store.is_demo,
    period,
    summary: {
      income: range.income,
      expense: range.expense,
      net: range.net,
      saving_rate: range.saving_rate,
      transaction_count: range.transaction_count,
      transfer_count: transactions.filter((tx) => tx.type === "transfer").length,
      wallets_total: netWorth.wallets,
      assets_total: netWorth.assets,
      portfolio_market_value: netWorth.portfolio,
      net_worth: netWorth.total,
      previous_income: previous.income,
      previous_expense: previous.expense,
      income_delta_pct: delta(range.income, previous.income),
      expense_delta_pct: delta(range.expense, previous.expense),
    },
    income_categories: getCategoryBreakdownForRange(store, period.start, period.end, "income", {
      start: period.comparisonStart,
      end: period.comparisonEnd,
    }),
    expense_categories: getCategoryBreakdownForRange(store, period.start, period.end, "expense", {
      start: period.comparisonStart,
      end: period.comparisonEnd,
    }),
    wallets: store.wallets
      .filter((wallet) => !wallet.is_archived)
      .map((wallet) => ({
        name: wallet.name,
        type_label: WALLET_TYPE_LABELS[wallet.type],
        balance: wallet.current_balance,
        is_default: wallet.is_default,
      })),
    assets: store.assets.map((asset) => {
      const gain = asset.current_value !== null ? roundMoney(D(asset.current_value).minus(asset.purchase_price)) : null;
      return {
        name: asset.name,
        category: asset.category,
        purchase_date: asset.purchase_date,
        purchase_price: asset.purchase_price,
        current_value: asset.current_value,
        gain,
        gain_pct:
          gain !== null && asset.purchase_price > 0
            ? roundPct(D(gain).div(asset.purchase_price).mul(100))
            : null,
      };
    }),
    portfolio: {
      holdings: portfolio.holdings.map((holding) => ({
        symbol: holding.symbol,
        name: holding.name,
        lots: holding.lots,
        avg_cost_per_share: holding.avg_cost_per_share,
        last_price: holding.last_price,
        market_value: holding.market_value,
        unrealized_pl: holding.unrealized_pl,
        unrealized_pl_pct: holding.unrealized_pl_pct,
        dividends_total: holding.dividends_total,
      })),
      market_value: portfolio.market_value,
      cost_basis: portfolio.cost_basis,
      unrealized_pl: portfolio.unrealized_pl,
      unrealized_pl_pct: portfolio.unrealized_pl_pct,
      realized_pl: portfolio.realized_pl,
      dividends_total: portfolio.dividends_total,
      total_return: portfolio.total_return,
    },
    goals: getAllGoalProgress(store).map((progress) => ({
      name: progress.goal.name,
      target_amount: progress.goal.target_amount,
      saved: progress.saved,
      progress_pct: progress.progress_pct,
      deadline: progress.goal.deadline,
      status_label: progress.status_label,
    })),
    monthly: period.months.map((item) => getMonthlySummary(store, item.year, item.month)),
    transactions,
  };
}
