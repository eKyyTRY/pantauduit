import { addDays, differenceInCalendarDays, format, parseISO, subDays } from "date-fns";
import type { AlertItem, AppStore, CashflowPoint, CategoryBreakdownItem } from "./types";
import {
  D,
  getCategoryBreakdownForRange,
  getRangeSummary,
  roundMoney,
  roundPct,
  transactionsInRange,
  type RangeSummary,
} from "./finance";
import {
  datePart,
  formatDateID,
  formatDateShort,
  formatMonthShort,
  formatMonthYear,
  monthRange,
  shiftYearMonth,
  todayISO,
} from "./format";

export type RangePreset = "this_month" | "last_month" | "3m" | "6m" | "12m" | "this_year" | "custom";

export interface AnalyticsRange {
  preset: RangePreset;
  start: string;
  end: string;
  label: string;
  prevStart: string;
  prevEnd: string;
  prevLabel: string;
  span_days: number;
}

export type AnalyticsRangeResult =
  | { ok: true; range: AnalyticsRange }
  | { ok: false; error: string };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_CUSTOM_DAYS = 366 * 5;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function equalPrevious(start: string, end: string): { prevStart: string; prevEnd: string } {
  const span = differenceInCalendarDays(parseISO(end), parseISO(start)) + 1;
  const prevEndDate = subDays(parseISO(start), 1);
  const prevStartDate = subDays(prevEndDate, span - 1);
  return {
    prevStart: format(prevStartDate, "yyyy-MM-dd"),
    prevEnd: format(prevEndDate, "yyyy-MM-dd"),
  };
}

export function resolveAnalyticsRange(
  preset: RangePreset,
  custom?: { start?: string; end?: string },
  today: string = todayISO(),
): AnalyticsRangeResult {
  const todayDate = parseISO(today);
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const todayDay = Number(today.slice(8, 10));

  if (preset === "this_month") {
    const start = `${year}-${pad(month)}-01`;
    const prev = shiftYearMonth(year, month, -1);
    const prevDays = new Date(prev.year, prev.month, 0).getDate();
    const prevCutoff = Math.min(todayDay, prevDays);
    const prevStart = `${prev.year}-${pad(prev.month)}-01`;
    const prevEnd = `${prev.year}-${pad(prev.month)}-${pad(prevCutoff)}`;
    return {
      ok: true,
      range: {
        preset,
        start,
        end: today,
        label: `${formatMonthYear(year, month)} (1–${todayDay})`,
        prevStart,
        prevEnd,
        prevLabel: `${formatMonthYear(prev.year, prev.month)} (1–${prevCutoff})`,
        span_days: todayDay,
      },
    };
  }

  if (preset === "last_month") {
    const prev = shiftYearMonth(year, month, -1);
    const range = monthRange(prev.year, prev.month);
    const prevPrev = shiftYearMonth(prev.year, prev.month, -1);
    const prevRange = monthRange(prevPrev.year, prevPrev.month);
    return {
      ok: true,
      range: {
        preset,
        start: range.start,
        end: range.end,
        label: formatMonthYear(prev.year, prev.month),
        prevStart: prevRange.start,
        prevEnd: prevRange.end,
        prevLabel: formatMonthYear(prevPrev.year, prevPrev.month),
        span_days: differenceInCalendarDays(parseISO(range.end), parseISO(range.start)) + 1,
      },
    };
  }

  if (preset === "3m" || preset === "6m" || preset === "12m") {
    const count = preset === "3m" ? 3 : preset === "6m" ? 6 : 12;
    const first = shiftYearMonth(year, month, -(count - 1));
    const start = `${first.year}-${pad(first.month)}-01`;
    const { prevStart, prevEnd } = equalPrevious(start, today);
    const span = differenceInCalendarDays(todayDate, parseISO(start)) + 1;
    return {
      ok: true,
      range: {
        preset,
        start,
        end: today,
        label: `${count} bulan terakhir (${formatDateShort(start)} – ${formatDateShort(today)})`,
        prevStart,
        prevEnd,
        prevLabel: `${formatDateShort(prevStart)} – ${formatDateShort(prevEnd)}`,
        span_days: span,
      },
    };
  }

  if (preset === "this_year") {
    const start = `${year}-01-01`;
    const { prevStart, prevEnd } = equalPrevious(start, today);
    const span = differenceInCalendarDays(todayDate, parseISO(start)) + 1;
    return {
      ok: true,
      range: {
        preset,
        start,
        end: today,
        label: `Tahun ${year} (1 Jan – ${formatDateShort(today)})`,
        prevStart,
        prevEnd,
        prevLabel: `${formatDateShort(prevStart)} – ${formatDateShort(prevEnd)}`,
        span_days: span,
      },
    };
  }

  const start = custom?.start ?? "";
  const end = custom?.end ?? "";
  if (!DATE_RE.test(start) || !DATE_RE.test(end)) {
    return { ok: false, error: "Isi tanggal mulai dan tanggal akhir terlebih dahulu." };
  }
  const startDate = parseISO(start);
  const endDate = parseISO(end);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return { ok: false, error: "Tanggal tidak valid." };
  }
  if (start > end) return { ok: false, error: "Tanggal mulai tidak boleh setelah tanggal akhir." };
  if (end > today) return { ok: false, error: "Tanggal akhir tidak boleh di masa depan." };
  if (start < "2000-01-01") return { ok: false, error: "Tanggal mulai terlalu lampau." };
  const span = differenceInCalendarDays(endDate, startDate) + 1;
  if (span > MAX_CUSTOM_DAYS) return { ok: false, error: "Rentang kustom maksimal 5 tahun." };
  const { prevStart, prevEnd } = equalPrevious(start, end);
  return {
    ok: true,
    range: {
      preset: "custom",
      start,
      end,
      label: `${formatDateID(start)} s.d. ${formatDateID(end)}`,
      prevStart,
      prevEnd,
      prevLabel: `${formatDateID(prevStart)} s.d. ${formatDateID(prevEnd)}`,
      span_days: span,
    },
  };
}

export type TrendGranularity = "daily" | "weekly" | "monthly";

export function bucketTrend(
  store: AppStore,
  start: string,
  end: string,
): { granularity: TrendGranularity; points: CashflowPoint[] } {
  const span = differenceInCalendarDays(parseISO(end), parseISO(start)) + 1;
  const granularity: TrendGranularity = span <= 31 ? "daily" : span <= 120 ? "weekly" : "monthly";
  const rows = transactionsInRange(store, start, end).filter((tx) => tx.type !== "transfer");
  const points: CashflowPoint[] = [];

  if (granularity === "daily") {
    const map = new Map<string, { income: ReturnType<typeof D>; expense: ReturnType<typeof D> }>();
    for (const tx of rows) {
      const date = datePart(tx.occurred_at);
      const entry = map.get(date) ?? { income: D(0), expense: D(0) };
      if (tx.type === "income") entry.income = entry.income.plus(D(tx.amount));
      else entry.expense = entry.expense.plus(D(tx.amount));
      map.set(date, entry);
    }
    for (let i = 0; i < span; i += 1) {
      const date = format(addDays(parseISO(start), i), "yyyy-MM-dd");
      const entry = map.get(date);
      const income = roundMoney(entry?.income ?? D(0));
      const expense = roundMoney(entry?.expense ?? D(0));
      points.push({
        key: date,
        label: format(parseISO(date), "d/M"),
        income,
        expense,
        net: roundMoney(D(income).minus(expense)),
      });
    }
    return { granularity, points };
  }

  if (granularity === "weekly") {
    const map = new Map<string, { income: ReturnType<typeof D>; expense: ReturnType<typeof D> }>();
    const bucketOf = (date: string) => {
      const offset = differenceInCalendarDays(parseISO(date), parseISO(start));
      return Math.floor(offset / 7);
    };
    for (const tx of rows) {
      const key = String(bucketOf(datePart(tx.occurred_at)));
      const entry = map.get(key) ?? { income: D(0), expense: D(0) };
      if (tx.type === "income") entry.income = entry.income.plus(D(tx.amount));
      else entry.expense = entry.expense.plus(D(tx.amount));
      map.set(key, entry);
    }
    const buckets = Math.ceil(span / 7);
    for (let i = 0; i < buckets; i += 1) {
      const bucketStart = format(addDays(parseISO(start), i * 7), "yyyy-MM-dd");
      const entry = map.get(String(i));
      const income = roundMoney(entry?.income ?? D(0));
      const expense = roundMoney(entry?.expense ?? D(0));
      points.push({
        key: bucketStart,
        label: formatDateShort(bucketStart),
        income,
        expense,
        net: roundMoney(D(income).minus(expense)),
      });
    }
    return { granularity, points };
  }

  const startDate = parseISO(start);
  const endDate = parseISO(end);
  let cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
  while (cursor.getTime() <= endDate.getTime()) {
    const year = cursor.getFullYear();
    const month = cursor.getMonth() + 1;
    const bounds = monthRange(year, month);
    const clipStart = bounds.start < start ? start : bounds.start;
    const clipEnd = bounds.end > end ? end : bounds.end;
    const summary = getRangeSummary(store, clipStart, clipEnd);
    points.push({
      key: `${year}-${pad(month)}`,
      label: formatMonthShort(year, month),
      income: summary.income,
      expense: summary.expense,
      net: summary.net,
    });
    cursor = new Date(year, month, 1);
  }
  return { granularity, points };
}

export interface ActivityDay {
  date: string;
  income: number;
  expense: number;
  count: number;
}

export function buildActivityDays(store: AppStore, start: string, end: string): ActivityDay[] {
  const span = differenceInCalendarDays(parseISO(end), parseISO(start)) + 1;
  const clippedStart = span > 371 ? format(subDays(parseISO(end), 370), "yyyy-MM-dd") : start;
  const days = differenceInCalendarDays(parseISO(end), parseISO(clippedStart)) + 1;
  const map = new Map<string, { income: ReturnType<typeof D>; expense: ReturnType<typeof D>; count: number }>();
  for (const tx of transactionsInRange(store, clippedStart, end)) {
    if (tx.type === "transfer") continue;
    const date = datePart(tx.occurred_at);
    const entry = map.get(date) ?? { income: D(0), expense: D(0), count: 0 };
    if (tx.type === "income") entry.income = entry.income.plus(D(tx.amount));
    else entry.expense = entry.expense.plus(D(tx.amount));
    entry.count += 1;
    map.set(date, entry);
  }
  const result: ActivityDay[] = [];
  for (let i = 0; i < days; i += 1) {
    const date = format(addDays(parseISO(clippedStart), i), "yyyy-MM-dd");
    const entry = map.get(date);
    result.push({
      date,
      income: roundMoney(entry?.income ?? D(0)),
      expense: roundMoney(entry?.expense ?? D(0)),
      count: entry?.count ?? 0,
    });
  }
  return result;
}

export interface MonthlyAnalyticsRow {
  year: number;
  month: number;
  label: string;
  income: number;
  expense: number;
  net: number;
  saving_rate: number | null;
  transaction_count: number;
}

export function buildMonthlyRows(store: AppStore, start: string, end: string): MonthlyAnalyticsRow[] {
  const startDate = parseISO(start);
  const endDate = parseISO(end);
  const rows: MonthlyAnalyticsRow[] = [];
  let cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
  while (cursor.getTime() <= endDate.getTime()) {
    const year = cursor.getFullYear();
    const month = cursor.getMonth() + 1;
    const bounds = monthRange(year, month);
    const clipStart = bounds.start < start ? start : bounds.start;
    const clipEnd = bounds.end > end ? end : bounds.end;
    const summary = getRangeSummary(store, clipStart, clipEnd);
    rows.push({
      year,
      month,
      label: formatMonthYear(year, month),
      income: summary.income,
      expense: summary.expense,
      net: summary.net,
      saving_rate: summary.saving_rate,
      transaction_count: summary.transaction_count,
    });
    cursor = new Date(year, month, 1);
  }
  return rows;
}

export interface YearlyAnalyticsRow {
  year: number;
  income: number;
  expense: number;
  net: number;
  saving_rate: number | null;
  transaction_count: number;
  months: number;
}

export function buildYearlyRows(monthly: MonthlyAnalyticsRow[]): YearlyAnalyticsRow[] {
  const map = new Map<number, YearlyAnalyticsRow & { incomeD: ReturnType<typeof D>; expenseD: ReturnType<typeof D> }>();
  for (const row of monthly) {
    const entry =
      map.get(row.year) ??
      {
        year: row.year,
        income: 0,
        expense: 0,
        net: 0,
        saving_rate: null,
        transaction_count: 0,
        months: 0,
        incomeD: D(0),
        expenseD: D(0),
      };
    entry.incomeD = entry.incomeD.plus(D(row.income));
    entry.expenseD = entry.expenseD.plus(D(row.expense));
    entry.transaction_count += row.transaction_count;
    entry.months += 1;
    map.set(row.year, entry);
  }
  return Array.from(map.values())
    .map((entry) => {
      const income = roundMoney(entry.incomeD);
      const expense = roundMoney(entry.expenseD);
      const net = roundMoney(entry.incomeD.minus(entry.expenseD));
      return {
        year: entry.year,
        income,
        expense,
        net,
        saving_rate: entry.incomeD.gt(0) ? roundPct(entry.incomeD.minus(entry.expenseD).div(entry.incomeD).mul(100)) : null,
        transaction_count: entry.transaction_count,
        months: entry.months,
      };
    })
    .sort((a, b) => b.year - a.year);
}

export function getRangeAlerts(
  range: AnalyticsRange,
  current: RangeSummary,
  previous: RangeSummary,
  breakdown: CategoryBreakdownItem[],
): AlertItem[] {
  const alerts: AlertItem[] = [];
  if (current.expense > current.income && current.expense > 0) {
    const diff = roundMoney(D(current.expense).minus(current.income));
    alerts.push({
      id: "range-overspending",
      severity: "danger",
      title: "Pengeluaran melebihi pemasukan",
      description: `Pada periode ini pengeluaran lebih besar ${formatShortIdr(diff)} dari pemasukan.`,
      href: "/transactions?type=expense",
    });
  }
  for (const item of breakdown) {
    const diff = roundMoney(D(item.amount).minus(item.previous_amount));
    const spike =
      diff >= 200_000 && (item.previous_amount === 0 || (item.delta_pct ?? 0) >= 40);
    if (!spike) continue;
    alerts.push({
      id: `range-spike-${item.category_id}`,
      severity: "warning",
      title: `${item.name} naik signifikan`,
      description:
        item.previous_amount === 0
          ? `Muncul ${formatShortIdr(item.amount)} pada periode ini tanpa pembanding di periode sebelumnya.`
          : `Naik ${(item.delta_pct ?? 0).toLocaleString("id-ID", { maximumFractionDigits: 1 })}% dibanding periode sebelumnya (${formatShortIdr(diff)}).`,
      href: `/transactions?type=expense&category=${item.category_id}`,
    });
  }
  if (
    current.saving_rate !== null &&
    previous.saving_rate !== null &&
    current.saving_rate < previous.saving_rate - 10
  ) {
    alerts.push({
      id: "range-saving-rate",
      severity: "warning",
      title: "Saving rate menurun",
      description: `Saving rate periode ini ${current.saving_rate.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%, turun dari ${previous.saving_rate.toLocaleString("id-ID", { maximumFractionDigits: 1 })}% di ${range.prevLabel}.`,
      href: "/statistics",
    });
  }
  return alerts;
}

function formatShortIdr(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `Rp${(abs / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
  }
  if (abs >= 1_000) {
    return `Rp${(abs / 1_000).toLocaleString("id-ID", { maximumFractionDigits: 0 })} rb`;
  }
  return `Rp${abs.toLocaleString("id-ID")}`;
}

export function getComparisonBreakdown(
  store: AppStore,
  range: AnalyticsRange,
  type: "expense" | "income" = "expense",
): CategoryBreakdownItem[] {
  return getCategoryBreakdownForRange(store, range.start, range.end, type, {
    start: range.prevStart,
    end: range.prevEnd,
  });
}
