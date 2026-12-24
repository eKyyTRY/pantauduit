import Decimal from "decimal.js";
import { addDays, format, parseISO, subDays } from "date-fns";
import type {
  AlertItem,
  AppStore,
  BudgetProgress,
  CashflowPoint,
  CategoryBreakdownItem,
  CategoryType,
  GoalProgress,
  MonthlySummary,
  SavingGoal,
  Transaction,
} from "./types";
import { getDueReminders, reminderStatusLabel } from "./reminders";
import { calculatePortfolio } from "./portfolio";
import {
  currentYearMonth,
  datePart,
  daysBetween,
  formatMonthShort,
  formatMonthYear,
  monthRange,
  shiftYearMonth,
  todayISO,
} from "./format";

export const D = (value: number | string | Decimal) => new Decimal(value);

export function roundMoney(value: Decimal): number {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

export function roundPct(value: Decimal): number {
  return value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber();
}

export function recalcWalletBalances(store: AppStore): void {
  const balances = new Map<string, Decimal>();
  for (const wallet of store.wallets) {
    balances.set(wallet.id, D(wallet.initial_balance).plus(D(wallet.balance_adjustment ?? 0)));
  }

  for (const tx of store.transactions) {
    const amount = D(tx.amount);
    if (tx.type === "income") {
      balances.set(tx.wallet_id, (balances.get(tx.wallet_id) ?? D(0)).plus(amount));
    } else if (tx.type === "expense") {
      balances.set(tx.wallet_id, (balances.get(tx.wallet_id) ?? D(0)).minus(amount));
    } else {
      balances.set(tx.wallet_id, (balances.get(tx.wallet_id) ?? D(0)).minus(amount));
      if (tx.to_wallet_id) {
        balances.set(tx.to_wallet_id, (balances.get(tx.to_wallet_id) ?? D(0)).plus(amount));
      }
    }
  }

  // Pembelian saham dari dompet mengurangi saldo dompet; penjualan menambah saldo bersih.
  for (const tx of store.portfolio_transactions) {
    if (!tx.wallet_id || !balances.has(tx.wallet_id)) continue;
    const gross = D(tx.lots).mul(100).mul(D(tx.price_per_share));
    const fee = D(tx.fee);
    const delta = tx.type === "buy" ? gross.plus(fee).neg() : gross.minus(fee);
    balances.set(tx.wallet_id, (balances.get(tx.wallet_id) ?? D(0)).plus(delta));
  }

  for (const wallet of store.wallets) {
    wallet.current_balance = roundMoney(balances.get(wallet.id) ?? D(0));
  }
}

export function getActiveWallets(store: AppStore) {
  return store.wallets.filter((wallet) => !wallet.is_archived);
}

export function getWalletTotal(store: AppStore): number {
  return roundMoney(
    getActiveWallets(store).reduce((sum, wallet) => sum.plus(D(wallet.current_balance)), D(0)),
  );
}

export function getNonCashAssetsTotal(store: AppStore): number {
  return roundMoney(
    store.assets.reduce(
      (sum, asset) => (asset.current_value !== null ? sum.plus(D(asset.current_value)) : sum),
      D(0),
    ),
  );
}

export function getNetWorthBreakdown(store: AppStore): {
  wallets: number;
  assets: number;
  portfolio: number;
  total: number;
} {
  const wallets = getWalletTotal(store);
  const assets = getNonCashAssetsTotal(store);
  const portfolio = calculatePortfolio(store).market_value;
  return {
    wallets,
    assets,
    portfolio,
    total: roundMoney(D(wallets).plus(assets).plus(portfolio)),
  };
}

export function transactionsInRange(
  store: AppStore,
  start: string,
  end: string,
): Transaction[] {
  return store.transactions.filter((tx) => {
    const date = datePart(tx.occurred_at);
    return date >= datePart(start) && date <= datePart(end);
  });
}

export function getMonthlySummary(store: AppStore, year: number, month: number): MonthlySummary {
  const { start, end } = monthRange(year, month);
  const rows = transactionsInRange(store, start, end);
  let income = D(0);
  let expense = D(0);
  for (const tx of rows) {
    if (tx.type === "income") income = income.plus(D(tx.amount));
    if (tx.type === "expense") expense = expense.plus(D(tx.amount));
  }
  const net = income.minus(expense);
  const savingRate = income.gt(0) ? roundPct(net.div(income).mul(100)) : null;
  return {
    year,
    month,
    label: formatMonthYear(year, month),
    income: roundMoney(income),
    expense: roundMoney(expense),
    net: roundMoney(net),
    saving_rate: savingRate,
    transaction_count: rows.length,
  };
}

export function getCurrentMonthSummary(store: AppStore): MonthlySummary {
  const { year, month } = currentYearMonth();
  return getMonthlySummary(store, year, month);
}

export function getPreviousMonthSummary(store: AppStore): MonthlySummary {
  const { year, month } = currentYearMonth();
  const prev = shiftYearMonth(year, month, -1);
  return getMonthlySummary(store, prev.year, prev.month);
}

export function getCashflowSeries(store: AppStore, months = 6): CashflowPoint[] {
  const { year, month } = currentYearMonth();
  const points: CashflowPoint[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const ym = shiftYearMonth(year, month, -i);
    const summary = getMonthlySummary(store, ym.year, ym.month);
    points.push({
      key: `${ym.year}-${String(ym.month).padStart(2, "0")}`,
      label: formatMonthShort(ym.year, ym.month),
      income: summary.income,
      expense: summary.expense,
      net: summary.net,
    });
  }
  return points;
}

export function getCategoryBreakdown(
  store: AppStore,
  year: number,
  month: number,
  type: CategoryType = "expense",
): CategoryBreakdownItem[] {
  const current = monthRange(year, month);
  const prevYM = shiftYearMonth(year, month, -1);
  const previous = monthRange(prevYM.year, prevYM.month);
  const currentRows = transactionsInRange(store, current.start, current.end).filter(
    (tx) => tx.type === type,
  );
  const previousRows = transactionsInRange(store, previous.start, previous.end).filter(
    (tx) => tx.type === type,
  );

  const currentTotals = new Map<string, Decimal>();
  const previousTotals = new Map<string, Decimal>();
  let total = D(0);

  for (const tx of currentRows) {
    if (!tx.category_id) continue;
    currentTotals.set(tx.category_id, (currentTotals.get(tx.category_id) ?? D(0)).plus(D(tx.amount)));
    total = total.plus(D(tx.amount));
  }
  for (const tx of previousRows) {
    if (!tx.category_id) continue;
    previousTotals.set(tx.category_id, (previousTotals.get(tx.category_id) ?? D(0)).plus(D(tx.amount)));
  }

  const items: CategoryBreakdownItem[] = [];
  for (const [categoryId, amount] of currentTotals.entries()) {
    const category = store.categories.find((c) => c.id === categoryId);
    const prevAmount = previousTotals.get(categoryId) ?? D(0);
    const deltaPct = prevAmount.gt(0)
      ? roundPct(amount.minus(prevAmount).div(prevAmount).mul(100))
      : null;
    items.push({
      category_id: categoryId,
      name: category?.name ?? "Tanpa kategori",
      color: category?.color ?? "#94A3B8",
      amount: roundMoney(amount),
      pct: total.gt(0) ? roundPct(amount.div(total).mul(100)) : 0,
      previous_amount: roundMoney(prevAmount),
      delta_pct: deltaPct,
      is_archived: category?.is_archived ?? false,
    });
  }

  return items.sort((a, b) => b.amount - a.amount);
}

export function getAverageMonthly(store: AppStore, type: CategoryType, months = 3): number {
  const { year, month } = currentYearMonth();
  let total = D(0);
  for (let i = 1; i <= months; i += 1) {
    const ym = shiftYearMonth(year, month, -i);
    const summary = getMonthlySummary(store, ym.year, ym.month);
    total = total.plus(D(type === "expense" ? summary.expense : summary.income));
  }
  return roundMoney(total.div(months));
}

export function getGoalProgress(store: AppStore, goal: SavingGoal): GoalProgress {
  const contributions = store.goal_contributions
    .filter((c) => c.goal_id === goal.id)
    .sort((a, b) => a.contributed_at.localeCompare(b.contributed_at));
  const saved = contributions.reduce((sum, c) => sum.plus(D(c.amount)), D(0));
  const target = D(goal.target_amount);
  const remaining = Decimal.max(target.minus(saved), D(0));
  const progressPct = target.gt(0)
    ? Math.min(100, roundPct(saved.div(target).mul(100)))
    : 0;
  const today = todayISO();
  const daysLeft = daysBetween(today, goal.deadline);
  const monthsLeft = Math.max(Math.ceil(daysLeft / 30), 1);
  const monthlyNeeded = remaining.gt(0) ? roundMoney(remaining.div(monthsLeft)) : 0;

  const threeMonthsAgo = new Date();
  threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
  const cutoff = threeMonthsAgo.toISOString().slice(0, 10);
  const recentContributions = contributions.filter((c) => datePart(c.contributed_at) >= cutoff);
  const recentTotal = recentContributions.reduce((sum, c) => sum.plus(D(c.amount)), D(0));
  const avgMonthly = roundMoney(recentTotal.div(3));
  const projectedMonths = avgMonthly > 0 && remaining.gt(0)
    ? Math.ceil(remaining.div(avgMonthly).toNumber())
    : remaining.eq(0)
      ? 0
      : null;
  const isLate = daysLeft < 0 && saved.lt(target);
  const achieved = saved.gte(target);

  let statusLabel: GoalProgress["status_label"] = "Aktif";
  if (achieved) statusLabel = "Tercapai";
  else if (isLate) statusLabel = "Terlambat";
  else if (avgMonthly <= 0 || projectedMonths === null) statusLabel = "Belum ada data";
  else {
    const daysNeeded = projectedMonths * 30;
    statusLabel = daysNeeded <= daysLeft ? "On-track" : "Aktif";
  }

  return {
    goal,
    saved: roundMoney(saved),
    remaining: roundMoney(remaining),
    progress_pct: progressPct,
    months_left: monthsLeft,
    monthly_needed: monthlyNeeded,
    avg_monthly_contribution: avgMonthly,
    projected_months: projectedMonths,
    status_label: statusLabel,
    is_late: isLate,
  };
}

export function getAllGoalProgress(store: AppStore): GoalProgress[] {
  return store.saving_goals
    .filter((goal) => goal.status !== "archived")
    .map((goal) => getGoalProgress(store, goal))
    .sort((a, b) => a.goal.deadline.localeCompare(b.goal.deadline));
}

export function getGoalReminders(store: AppStore, progress: GoalProgress): string[] {
  const reminders: string[] = [];
  if (progress.status_label === "Tercapai" || progress.goal.status === "archived") return reminders;
  const today = todayISO();
  const daysLeft = daysBetween(today, progress.goal.deadline);
  const contributions = store.goal_contributions.filter((item) => item.goal_id === progress.goal.id);

  if (progress.is_late) {
    reminders.push("Tenggat sudah lewat dan target belum tercapai. Status target: Terlambat.");
  } else if (daysLeft >= 0 && daysLeft <= 30 && progress.progress_pct < 80) {
    reminders.push(
      `Tenggat tinggal ${daysLeft} hari, sedangkan progres baru ${progress.progress_pct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%.`,
    );
  }

  const lastDate = contributions
    .map((item) => datePart(item.contributed_at))
    .sort()
    .pop();
  if (!lastDate) {
    reminders.push("Belum ada kontribusi. Catat kontribusi pertama agar proyeksi bisa dihitung.");
  } else {
    const idleDays = daysBetween(lastDate, today);
    if (idleDays >= 30) {
      reminders.push(`Sudah ${idleDays} hari sejak kontribusi terakhir.`);
    }
  }

  if (progress.projected_months !== null && !progress.is_late && progress.projected_months * 30 > daysLeft) {
    reminders.push(
      `Dengan rata-rata kontribusi 3 bulan terakhir, target diperkirakan selesai dalam ${progress.projected_months} bulan, melewati tenggat.`,
    );
  }
  return reminders;
}

export function getCategorySpikes(store: AppStore): AlertItem[] {  const { year, month } = currentYearMonth();
  const current = monthRange(year, month);
  const rows = transactionsInRange(store, current.start, current.end).filter(
    (tx) => tx.type === "expense" && tx.category_id,
  );
  const currentByCategory = new Map<string, Decimal>();
  for (const tx of rows) {
    if (!tx.category_id) continue;
    currentByCategory.set(
      tx.category_id,
      (currentByCategory.get(tx.category_id) ?? D(0)).plus(D(tx.amount)),
    );
  }

  const alerts: AlertItem[] = [];
  for (const [categoryId, amount] of currentByCategory.entries()) {
    const prevTotals: Decimal[] = [];
    for (let i = 1; i <= 3; i += 1) {
      const ym = shiftYearMonth(year, month, -i);
      const range = monthRange(ym.year, ym.month);
      const prevRows = transactionsInRange(store, range.start, range.end).filter(
        (tx) => tx.type === "expense" && tx.category_id === categoryId,
      );
      prevTotals.push(prevRows.reduce((sum, tx) => sum.plus(D(tx.amount)), D(0)));
    }
    const avg = prevTotals.reduce((sum, v) => sum.plus(v), D(0)).div(3);
    const diff = amount.minus(avg);
    if (diff.gte(200_000) && (avg.eq(0) || amount.minus(avg).div(avg).mul(100).gte(40))) {
      const category = store.categories.find((c) => c.id === categoryId);
      const pct = avg.gt(0) ? roundPct(diff.div(avg).mul(100)) : null;
      alerts.push({
        id: `spike-${categoryId}`,
        severity: "warning",
        title: `${category?.name ?? "Kategori"} naik tidak wajar`,
        description:
          pct !== null
            ? `Naik ${pct.toLocaleString("id-ID", { maximumFractionDigits: 0 })}% dibanding rata-rata 3 bulan sebelumnya.`
            : "Pengeluaran kategori ini muncul signifikan bulan ini.",
        href: `/transactions?type=expense&category=${categoryId}`,
      });
    }
  }
  return alerts;
}

export interface SpendingAnomaly {
  id: string;
  category_id: string;
  category_name: string;
  category_color: string | null;
  amount: number;
  previous_average: number;
  delta_amount: number;
  delta_pct: number | null;
  transaction_count: number;
  largest_transaction: { amount: number; date: string } | null;
  month_label: string;
}

export function getSpendingAnomalies(store: AppStore): SpendingAnomaly[] {
  const { year, month } = currentYearMonth();
  const range = monthRange(year, month);
  const today = todayISO();
  const effectiveEnd = range.end > today ? today : range.end;
  const currentRows = transactionsInRange(store, range.start, effectiveEnd).filter(
    (tx) => tx.type === "expense" && tx.category_id,
  );
  const rowsByCategory = new Map<string, Transaction[]>();
  for (const tx of currentRows) {
    if (!tx.category_id) continue;
    const list = rowsByCategory.get(tx.category_id) ?? [];
    list.push(tx);
    rowsByCategory.set(tx.category_id, list);
  }

  const anomalies: SpendingAnomaly[] = [];
  for (const [categoryId, rows] of rowsByCategory.entries()) {
    const amount = rows.reduce((sum, tx) => sum.plus(D(tx.amount)), D(0));
    const prevTotals: Decimal[] = [];
    for (let i = 1; i <= 3; i += 1) {
      const ym = shiftYearMonth(year, month, -i);
      const prevRange = monthRange(ym.year, ym.month);
      const prevRows = transactionsInRange(store, prevRange.start, prevRange.end).filter(
        (tx) => tx.type === "expense" && tx.category_id === categoryId,
      );
      prevTotals.push(prevRows.reduce((sum, tx) => sum.plus(D(tx.amount)), D(0)));
    }
    const avg = prevTotals.reduce((sum, value) => sum.plus(value), D(0)).div(3);
    const diff = amount.minus(avg);
    const pct = avg.gt(0) ? roundPct(diff.div(avg).mul(100)) : null;
    if (!(diff.gte(200_000) && (avg.eq(0) || (pct !== null && pct >= 40)))) continue;
    const category = store.categories.find((item) => item.id === categoryId);
    const largest = rows.reduce<Transaction | null>(
      (best, tx) => (best === null || tx.amount > best.amount ? tx : best),
      null,
    );
    anomalies.push({
      id: `spike-${categoryId}`,
      category_id: categoryId,
      category_name: category?.name ?? "Kategori dihapus",
      category_color: category?.color ?? null,
      amount: roundMoney(amount),
      previous_average: roundMoney(avg),
      delta_amount: roundMoney(diff),
      delta_pct: pct,
      transaction_count: rows.length,
      largest_transaction: largest
        ? { amount: largest.amount, date: datePart(largest.occurred_at) }
        : null,
      month_label: formatMonthYear(year, month),
    });
  }
  return anomalies.sort(
    (a, b) => (b.delta_pct ?? 0) - (a.delta_pct ?? 0) || b.delta_amount - a.delta_amount,
  );
}

function startOfWeekMonday(dateStr: string): string {
  const date = parseISO(datePart(dateStr));
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  return format(addDays(date, diff), "yyyy-MM-dd");
}

export function getBudgetProgress(
  store: AppStore,
  year: number,
  month: number,
  referenceDate: string = todayISO(),
): BudgetProgress[] {
  const monthBounds = monthRange(year, month);
  const now = currentYearMonth();
  const today = todayISO();
  const ref = datePart(referenceDate);
  const isCurrentMonth = year === now.year && month === now.month;
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthAnchor = isCurrentMonth ? today : monthBounds.end;
  const withinMonth = (date: string) => date >= monthBounds.start && date <= monthBounds.end;

  return store.budgets
    .map((budget): BudgetProgress => {
      const period = budget.period ?? "monthly";
      let start = monthBounds.start;
      let end = monthBounds.end;
      let periodDays = daysInMonth;
      let elapsedDays = daysInMonth;
      let daysLeft = 0;
      let activeWindow = false;

      if (period === "daily") {
        const day = withinMonth(ref) ? ref : monthAnchor;
        start = day;
        end = day;
        periodDays = 1;
        elapsedDays = 1;
        activeWindow = day === today;
        daysLeft = activeWindow ? 1 : 0;
      } else if (period === "weekly") {
        const anchor = withinMonth(ref) ? ref : monthAnchor;
        start = startOfWeekMonday(anchor);
        end = format(addDays(parseISO(start), 6), "yyyy-MM-dd");
        periodDays = 7;
        activeWindow = today >= start && today <= end;
        elapsedDays = activeWindow ? Math.max(1, daysBetween(start, today) + 1) : 7;
        daysLeft = activeWindow ? Math.max(daysBetween(today, end) + 1, 0) : 0;
      } else {
        activeWindow = isCurrentMonth;
        elapsedDays = isCurrentMonth ? Math.max(1, Number(today.slice(8, 10))) : daysInMonth;
        daysLeft = isCurrentMonth ? Math.max(daysInMonth - elapsedDays + 1, 0) : 0;
      }

      const expenseRows = transactionsInRange(store, start, end).filter((tx) => tx.type === "expense");
      const spentByCategory = new Map<string, Decimal>();
      let totalSpent = D(0);
      for (const tx of expenseRows) {
        totalSpent = totalSpent.plus(D(tx.amount));
        if (tx.category_id) {
          spentByCategory.set(tx.category_id, (spentByCategory.get(tx.category_id) ?? D(0)).plus(D(tx.amount)));
        }
      }

      const category = budget.category_id
        ? store.categories.find((item) => item.id === budget.category_id)
        : null;
      const spent = budget.category_id
        ? spentByCategory.get(budget.category_id) ?? D(0)
        : totalSpent;
      const amount = D(budget.amount);
      const remaining = Decimal.max(amount.minus(spent), D(0));
      const pct = amount.gt(0) ? roundPct(spent.div(amount).mul(100)) : 0;
      const status: BudgetProgress["status"] = spent.gt(amount)
        ? "exceeded"
        : pct >= budget.warn_pct
          ? "warning"
          : "safe";
      const dailyAllowance = daysLeft > 0 ? roundMoney(remaining.div(daysLeft)) : 0;
      const projected = activeWindow && elapsedDays > 0
        ? roundMoney(spent.div(elapsedDays).mul(periodDays))
        : roundMoney(spent);
      return {
        budget,
        category_name: budget.category_id ? category?.name ?? "Kategori dihapus" : "Semua pengeluaran",
        category_color: category?.color ?? null,
        spent: roundMoney(spent),
        remaining: roundMoney(remaining),
        pct,
        status,
        days_left: daysLeft,
        daily_allowance: dailyAllowance,
        projected_spend: projected,
      };
    })
    .sort((a, b) => {
      const order = { exceeded: 0, warning: 1, safe: 2 };
      return order[a.status] - order[b.status] || b.pct - a.pct;
    });
}

export function getBudgetAlerts(store: AppStore): AlertItem[] {
  const now = currentYearMonth();
  const alerts: AlertItem[] = [];
  for (const item of getBudgetProgress(store, now.year, now.month)) {
    if (item.status === "safe") continue;
    const name = item.category_name;
    if (item.status === "exceeded") {
      alerts.push({
        id: `budget-exceeded-${item.budget.id}`,
        severity: "danger",
        title: `Anggaran ${name} terlampaui`,
        description: `Pengeluaran ${formatShort(item.spent)} melebihi batas ${formatShort(item.budget.amount)}.`,
        href: "/statistics#anggaran",
      });
    } else {
      alerts.push({
        id: `budget-warning-${item.budget.id}`,
        severity: "warning",
        title: `Anggaran ${name} hampir habis`,
        description: `Sudah ${item.pct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}% terpakai, sisa ${formatShort(item.remaining)}.`,
        href: "/statistics#anggaran",
      });
    }
  }
  return alerts;
}

export function getReminderAlerts(store: AppStore): AlertItem[] {
  return getDueReminders(store).map((item) => ({
    id: `reminder-${item.reminder.id}`,
    severity: item.days_left < 0 ? "danger" : "warning",
    title: `Pengingat: ${item.reminder.title}`,
    description: item.reminder.amount
      ? `${reminderStatusLabel(item.days_left)} · ${formatShort(item.reminder.amount)}`
      : reminderStatusLabel(item.days_left),
    href: "/settings?tab=reminders",
  }));
}

export function getAlerts(store: AppStore): AlertItem[] {
  const alerts: AlertItem[] = [];
  const current = getCurrentMonthSummary(store);
  if (current.expense > current.income) {
    alerts.push({
      id: "overspending",
      severity: "danger",
      title: "Pengeluaran melebihi pemasukan",
      description: `Pengeluaran bulan ini melebihi pemasukan sebesar ${formatShort(current.expense - current.income)}.`,
      href: "/statistics",
    });
  }

  alerts.push(...getCategorySpikes(store));
  alerts.push(...getBudgetAlerts(store));
  alerts.push(...getReminderAlerts(store));

  for (const progress of getAllGoalProgress(store)) {
    const daysLeft = daysBetween(todayISO(), progress.goal.deadline);
    if (progress.status_label === "Tercapai") continue;
    if (progress.is_late) {
      alerts.push({
        id: `goal-late-${progress.goal.id}`,
        severity: "danger",
        title: `Target "${progress.goal.name}" terlambat`,
        description: `Sisa ${formatShort(progress.remaining)} dari target ${formatShort(progress.goal.target_amount)}.`,
        href: `/saving-goals/${progress.goal.id}`,
      });
    } else if (daysLeft >= 0 && daysLeft <= 30 && progress.progress_pct < 80) {
      alerts.push({
        id: `goal-deadline-${progress.goal.id}`,
        severity: "warning",
        title: `Target "${progress.goal.name}" mendekati tenggat`,
        description: `Tersisa ${daysLeft} hari dengan progress ${progress.progress_pct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%.`,
        href: `/saving-goals/${progress.goal.id}`,
      });
    }
  }

  return alerts.sort((a, b) => {
    const order = { danger: 0, warning: 1, info: 2 };
    return order[a.severity] - order[b.severity];
  });
}

function formatShort(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `Rp${(abs / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
  }
  return `Rp${(abs / 1_000).toLocaleString("id-ID", { maximumFractionDigits: 0 })} rb`;
}

export function getNetWorthHistory(store: AppStore) {
  return [...store.net_worth_snapshots].sort((a, b) =>
    a.snapshot_date.localeCompare(b.snapshot_date),
  );
}

export function getTopTransactions(
  store: AppStore,
  options: {
    type?: "income" | "expense";
    start?: string;
    end?: string;
    limit?: number;
  } = {},
): Transaction[] {
  const { type = "expense", start, end, limit = 5 } = options;
  return store.transactions
    .filter((tx) => tx.type === type)
    .filter((tx) => (start ? datePart(tx.occurred_at) >= datePart(start) : true))
    .filter((tx) => (end ? datePart(tx.occurred_at) <= datePart(end) : true))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, limit);
}

export function getCategoryName(store: AppStore, id: string | null): string {
  if (!id) return "Tanpa kategori";
  return store.categories.find((c) => c.id === id)?.name ?? "Tanpa kategori";
}

export function getWalletName(store: AppStore, id: string | null): string {
  if (!id) return "-";
  return store.wallets.find((w) => w.id === id)?.name ?? "-";
}

export interface RangeSummary {
  start: string;
  end: string;
  income: number;
  expense: number;
  net: number;
  saving_rate: number | null;
  transaction_count: number;
}

export function getRangeSummary(store: AppStore, start: string, end: string): RangeSummary {
  const rows = transactionsInRange(store, start, end);
  let income = D(0);
  let expense = D(0);
  for (const tx of rows) {
    if (tx.type === "income") income = income.plus(D(tx.amount));
    if (tx.type === "expense") expense = expense.plus(D(tx.amount));
  }
  const net = income.minus(expense);
  return {
    start: datePart(start),
    end: datePart(end),
    income: roundMoney(income),
    expense: roundMoney(expense),
    net: roundMoney(net),
    saving_rate: income.gt(0) ? roundPct(net.div(income).mul(100)) : null,
    transaction_count: rows.length,
  };
}

export function getCategoryBreakdownForRange(
  store: AppStore,
  start: string,
  end: string,
  type: CategoryType = "expense",
  compare?: { start: string; end: string },
): CategoryBreakdownItem[] {
  const currentRows = transactionsInRange(store, start, end).filter((tx) => tx.type === type);
  const previousRows = compare
    ? transactionsInRange(store, compare.start, compare.end).filter((tx) => tx.type === type)
    : [];
  const currentTotals = new Map<string, Decimal>();
  const previousTotals = new Map<string, Decimal>();
  let total = D(0);

  for (const tx of currentRows) {
    if (!tx.category_id) continue;
    currentTotals.set(tx.category_id, (currentTotals.get(tx.category_id) ?? D(0)).plus(D(tx.amount)));
    total = total.plus(D(tx.amount));
  }
  for (const tx of previousRows) {
    if (!tx.category_id) continue;
    previousTotals.set(tx.category_id, (previousTotals.get(tx.category_id) ?? D(0)).plus(D(tx.amount)));
  }

  const items: CategoryBreakdownItem[] = [];
  for (const [categoryId, amount] of currentTotals.entries()) {
    const category = store.categories.find((c) => c.id === categoryId);
    const prevAmount = previousTotals.get(categoryId) ?? D(0);
    items.push({
      category_id: categoryId,
      name: category?.name ?? "Tanpa kategori",
      color: category?.color ?? "#94A3B8",
      amount: roundMoney(amount),
      pct: total.gt(0) ? roundPct(amount.div(total).mul(100)) : 0,
      previous_amount: roundMoney(prevAmount),
      delta_pct: prevAmount.gt(0) ? roundPct(amount.minus(prevAmount).div(prevAmount).mul(100)) : null,
      is_archived: category?.is_archived ?? false,
    });
  }
  return items.sort((a, b) => b.amount - a.amount);
}

export interface MonthComparison {
  current: RangeSummary;
  previous: RangeSummary;
  income_delta_pct: number | null;
  expense_delta_pct: number | null;
  is_partial: boolean;
}

export function getMonthComparison(store: AppStore, year: number, month: number): MonthComparison {
  const now = currentYearMonth();
  const isCurrent = year === now.year && month === now.month;
  const daysInMonth = new Date(year, month, 0).getDate();
  const cutoffDay = isCurrent ? Number(todayISO().slice(8, 10)) : daysInMonth;
  const prev = shiftYearMonth(year, month, -1);
  const prevDays = new Date(prev.year, prev.month, 0).getDate();
  const prevCutoff = Math.min(cutoffDay, prevDays);
  const pad = (value: number) => String(value).padStart(2, "0");
  const start = `${year}-${pad(month)}-01`;
  const end = `${year}-${pad(month)}-${pad(cutoffDay)}`;
  const prevStart = `${prev.year}-${pad(prev.month)}-01`;
  const prevEnd = `${prev.year}-${pad(prev.month)}-${pad(prevCutoff)}`;
  const current = getRangeSummary(store, start, end);
  const previous = getRangeSummary(store, prevStart, prevEnd);
  const delta = (cur: number, prevValue: number) =>
    prevValue > 0 ? roundPct(D(cur).minus(prevValue).div(prevValue).mul(100)) : null;
  return {
    current,
    previous,
    income_delta_pct: delta(current.income, previous.income),
    expense_delta_pct: delta(current.expense, previous.expense),
    is_partial: isCurrent,
  };
}

export function getWalletBalanceHistory(
  store: AppStore,
  walletId: string,
  days = 30,
): Array<{ date: string; balance: number }> {
  const deltas = new Map<string, Decimal>();
  for (const tx of store.transactions) {
    const date = datePart(tx.occurred_at);
    if (tx.wallet_id === walletId) {
      const signed = tx.type === "income" ? D(tx.amount) : D(tx.amount).neg();
      deltas.set(date, (deltas.get(date) ?? D(0)).plus(signed));
    } else if (tx.type === "transfer" && tx.to_wallet_id === walletId) {
      deltas.set(date, (deltas.get(date) ?? D(0)).plus(D(tx.amount)));
    }
  }

  const wallet = store.wallets.find((w) => w.id === walletId);
  let running = D(wallet?.current_balance ?? 0);
  const today = parseISO(todayISO());
  const points: Array<{ date: string; balance: number }> = [];
  for (let i = 0; i < days; i += 1) {
    const date = format(subDays(today, i), "yyyy-MM-dd");
    points.push({ date, balance: roundMoney(running) });
    running = running.minus(deltas.get(date) ?? D(0));
  }
  return points.reverse();
}
