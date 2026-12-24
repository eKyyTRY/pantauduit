"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Info,
  Plus,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { IconBadge, ProgressLine, goalStatusTone, StatusBadge } from "@/components/controls";
import { KpiCard } from "@/components/kpi-card";
import { Money, useMoney } from "@/components/money";
import { CashflowChart, ChartCard, DonutChart, NetWorthChart, type DonutDatum } from "@/components/charts";
import { DynamicIcon } from "@/components/icons";
import { EmptyState, PageSkeleton } from "@/components/states";
import { useTransactionDialog } from "@/components/app/transaction-dialog";
import { DashboardWallets } from "@/components/app/dashboard-wallets";
import { useStore } from "@/lib/store";
import { useLiveMarket } from "@/lib/use-market-sync";
import {
  D,
  getActiveWallets,
  getAllGoalProgress,
  getAlerts,
  getCashflowSeries,
  getCategoryBreakdown,
  getCategoryName,
  getMonthComparison,
  getNetWorthBreakdown,
  getNetWorthHistory,
  getWalletName,
  getWalletTotal,
} from "@/lib/finance";
import { calculatePortfolio } from "@/lib/portfolio";
import {
  currentYearMonth,
  datePart,
  formatDateID,
  formatDateShort,
  formatDateTimeID,
  formatMonthYear,
  formatPercent,
  todayISO,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import type { AlertItem } from "@/lib/types";

function greetingFor(date: Date, t: (text: string) => string): string {
  const hour = date.getHours();
  if (hour < 11) return t("Selamat pagi");
  if (hour < 15) return t("Selamat siang");
  if (hour < 18) return t("Selamat sore");
  return t("Selamat malam");
}

export default function DashboardPage() {
  const { store, ready, session, period, setPeriod, shiftPeriod } = useStore();
  const { openTransactionDialog } = useTransactionDialog();
  const { format } = useMoney();
  const { t } = useI18n();

  const marketSymbols = useMemo(() => {
    const symbols = new Set<string>();
    for (const tx of store.portfolio_transactions) symbols.add(tx.symbol);
    for (const item of store.watchlist) symbols.add(item.symbol);
    return Array.from(symbols);
  }, [store.portfolio_transactions, store.watchlist]);
  const liveMarket = useLiveMarket(marketSymbols, store.stocks.length > 0);

  const handleRefreshMarket = async () => {
    const result = await liveMarket.refresh();
    if (!result.ok) {
      toast.error(result.error ?? "Gagal memperbarui harga.");
      return;
    }
    if (result.source === "mock") {
      toast.success("Harga simulasi diperbarui (bukan harga pasar nyata).");
    } else {
      toast.success(`${result.count ?? 0} harga diperbarui.`);
    }
  };

  const data = useMemo(() => {
    const netWorth = getNetWorthBreakdown(store);
    const comparison = getMonthComparison(store, period.year, period.month);
    const wallets = getActiveWallets(store);
    const walletsTotal = getWalletTotal(store);
    const cashflow = getCashflowSeries(store, 6);
    const breakdown = getCategoryBreakdown(store, period.year, period.month, "expense");
    const recent = [...store.transactions]
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at) || b.created_at.localeCompare(a.created_at))
      .slice(0, 5);
    const goals = getAllGoalProgress(store).slice(0, 3);
    const portfolio = calculatePortfolio(store);
    const alerts = getAlerts(store);
    const history = getNetWorthHistory(store).slice(-90);
    const netWorthPoints = history.map((row) => ({
      date: row.snapshot_date,
      net_worth: row.net_worth,
      wallets_total: row.wallets_total,
      assets_total: row.assets_total,
      investments_total: row.investments_total,
    }));
    const now = currentYearMonth();
    const periodIsCurrent = now.year === period.year && now.month === period.month;

    return {
      netWorth,
      comparison,
      wallets,
      walletsTotal,
      cashflow,
      breakdown,
      recent,
      goals,
      portfolio,
      alerts,
      history,
      netWorthPoints,
      periodIsCurrent,
    };
  }, [store, period]);

  if (!ready) return <PageSkeleton />;

  const periodLabel = formatMonthYear(period.year, period.month);
  const isEmpty =
    store.wallets.length === 0 &&
    store.transactions.length === 0 &&
    store.assets.length === 0 &&
    store.portfolio_transactions.length === 0 &&
    store.saving_goals.length === 0;

  if (isEmpty) {
    return (
      <div className="space-y-5">
        <h1 className="page-title">Dashboard</h1>
        <EmptyState
          icon={<DynamicIcon name="wallet" className="size-5" />}
          title={t("Belum ada data")}
          description={t("Tambah dompet dulu untuk mulai mencatat keuanganmu.")}
          action={
            <Link
              href="/wallets"
              className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              {t("Tambah dompet")}
            </Link>
          }
          className="py-16"
        />
      </div>
    );
  }

  const donutItems = data.breakdown.slice(0, 5).map((item) => ({
    name: item.name,
    value: item.amount,
    color: item.color,
  }));
  const restTotal = data.breakdown.slice(5).reduce((sum, item) => sum.plus(D(item.amount)), D(0));
  const donutData: DonutDatum[] =
    restTotal.gt(0) && donutItems.length > 0
      ? [...donutItems, { name: "Lainnya", value: restTotal.toNumber(), color: "#64748B" }]
      : donutItems;
  const totalExpense = data.breakdown.reduce((sum, item) => sum.plus(D(item.amount)), D(0)).toNumber();
  const comparisonLabel = t(data.comparison.is_partial ? "vs periode setara" : "vs bulan lalu");

  const alertIcon = (alert: AlertItem) =>
    alert.severity === "danger" ? (
      <TriangleAlert className="size-4 shrink-0 text-danger" aria-hidden="true" />
    ) : alert.severity === "warning" ? (
      <TriangleAlert className="size-4 shrink-0 text-warning" aria-hidden="true" />
    ) : (
      <Info className="size-4 shrink-0 text-brand-blue" aria-hidden="true" />
    );

  const gold = store.gold_price;
  const netWorthParts = [
    { label: "Dompet", value: data.netWorth.wallets, color: "var(--primary)" },
    { label: "Aset", value: data.netWorth.assets, color: "var(--warning)" },
    { label: "Saham", value: data.netWorth.portfolio, color: "var(--brand-blue)" },
  ];
  const netWorthBarTotal = netWorthParts.reduce((sum, part) => sum + Math.max(0, part.value), 0);

  const firstName = session?.name?.trim().split(/\s+/)[0] || "Kamu";

  return (
    <div className="space-y-5">
      <section aria-labelledby="dashboard-greeting" className="hero-panel min-w-0 p-5 sm:p-6 lg:p-7">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 space-y-2">
            <p className="section-eyebrow">{formatDateID(todayISO())}</p>
            <h1 id="dashboard-greeting" className="page-title">
              {greetingFor(new Date(), t)}, {firstName}.
            </h1>
            <p className="page-subtitle max-w-md">
              {t("Siap bantu catat keuanganmu hari ini. Ringkasan periode")} {periodLabel}.
            </p>
          </div>
          <div className="min-w-0 space-y-2 lg:text-right">
            <p className="section-label" id="net-worth-title">
              {t("Kekayaan bersih")}
            </p>
            <p className="tabular break-words text-[2rem] font-extrabold leading-none tracking-[-0.035em] text-ink sm:text-5xl lg:text-[3.25rem]">
              <Money value={data.netWorth.total} />
            </p>
            <p className="text-xs text-muted-foreground">{t("Per")} {formatDateID(todayISO())}</p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 border-t border-line/70 pt-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center">
          <dl className="grid grid-cols-3 divide-x divide-line rounded-2xl border border-line/70 bg-bg/30">
            {netWorthParts.map((part) => (
              <div key={part.label} className="min-w-0 space-y-1 px-3 py-3 sm:px-4">
                <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: part.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{t(part.label)}</span>
                </dt>
                <dd className="tabular text-xs font-semibold leading-tight text-ink sm:text-sm">
                  <Money value={part.value} />
                </dd>
              </div>
            ))}
          </dl>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{t("Komposisi kekayaan")}</span>
              <span className="tabular">{data.netWorth.total > 0 ? "100%" : "-"}</span>
            </div>
            <div
              className="flex h-2 overflow-hidden rounded-full bg-surface-2"
              role="img"
              aria-label={`Komposisi: ${netWorthParts
                .map((part) => `${t(part.label)} ${format(part.value)}`)
                .join(", ")}`}
            >
              {netWorthBarTotal > 0
                ? netWorthParts.map((part) => (
                    <span
                      key={part.label}
                      className="h-full"
                      style={{
                        width: `${(Math.max(0, part.value) / netWorthBarTotal) * 100}%`,
                        backgroundColor: part.color,
                      }}
                    />
                  ))
                : null}
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Ringkasan bulanan" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base font-bold tracking-tight text-ink">{t("Ringkasan")} {periodLabel}</h2>
            <div className="flex items-center gap-0.5 rounded-full border border-line bg-surface p-0.5">
              <button
                type="button"
                className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-2 hover:text-ink"
                aria-label={t("Bulan sebelumnya")}
                onClick={() => shiftPeriod(-1)}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              <span className="tabular px-2 text-xs font-medium text-ink">{periodLabel}</span>
              <button
                type="button"
                className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-2 hover:text-ink"
                aria-label={t("Bulan berikutnya")}
                onClick={() => shiftPeriod(1)}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!data.periodIsCurrent ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 rounded-full border-line"
                onClick={() => setPeriod(currentYearMonth())}
              >
                {t("Bulan ini")}
              </Button>
            ) : null}
            <Link
              href="/statistics"
              className="inline-flex min-h-11 items-center text-xs font-medium text-primary hover:underline sm:min-h-0"
            >
              {t("Statistik")}
            </Link>
          </div>
        </div>
        <div className="card-panel grid grid-cols-2 gap-px overflow-hidden border-line/80 bg-line/60 lg:grid-cols-4">
          <div className="bg-surface p-4 sm:p-5">
            <KpiCard
              bare
              label={t("Pemasukan")}
              value={<Money value={data.comparison.current.income} />}
              delta={{ value: data.comparison.income_delta_pct, label: comparisonLabel }}
              href="/transactions?type=income"
            />
          </div>
          <div className="bg-surface p-4 sm:p-5">
            <KpiCard
              bare
              label={t("Pengeluaran")}
              value={<Money value={data.comparison.current.expense} />}
              delta={{ value: data.comparison.expense_delta_pct, label: comparisonLabel, goodWhenUp: false }}
              href="/transactions?type=expense"
            />
          </div>
          <div className="bg-surface p-4 sm:p-5">
            <KpiCard
              bare
              label={t("Arus kas")}
              value={<Money value={data.comparison.current.net} signed />}
              href="/statistics"
            />
          </div>
          <div className="bg-surface p-4 sm:p-5">
            <KpiCard
              bare
              label={t("Saving rate")}
              value={
                <span className="tabular">
                  {data.comparison.current.saving_rate === null
                    ? "-"
                    : formatPercent(data.comparison.current.saving_rate)}
                </span>
              }
            />
          </div>
        </div>
      </section>

      <DashboardWallets wallets={data.wallets} totalBalance={data.walletsTotal} />

      {store.stocks.length > 0 || gold ? (
        <section aria-label="Pasar" className="card-panel p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold tracking-tight text-ink">{t("Pasar")}</h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => void handleRefreshMarket()}
                disabled={liveMarket.syncing || liveMarket.cooldownLeft > 0}
                className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-ink disabled:opacity-60 sm:min-h-0"
              >
                <RefreshCw
                  className={cn("size-3.5", liveMarket.syncing && "animate-spin")}
                  aria-hidden="true"
                />
                {liveMarket.syncing
                  ? t("Memperbarui...")
                  : liveMarket.cooldownLeft > 0
                    ? `${liveMarket.cooldownLeft}s`
                    : t("Refresh")}
              </button>
              <Link href="/investments" className="text-xs font-medium text-primary hover:underline">
                {t("Investasi")}
              </Link>
            </div>
          </div>
          <div className="flex snap-x gap-2 overflow-x-auto pb-1">
            {gold ? (
              <div className="flex shrink-0 snap-start items-center gap-2 rounded-xl border border-line/70 bg-surface-2 px-3 py-2">
                <DynamicIcon name="coins" className="size-4 text-warning" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ink">{t("Emas/g")}</p>
                  <p className="tabular text-sm font-semibold text-ink">{format(gold.price_per_gram)}</p>
                </div>
                {gold.previous_close_per_gram !== null ? (
                  <span
                    className={cn(
                      "tabular text-xs font-medium",
                      gold.price_per_gram >= gold.previous_close_per_gram ? "text-primary" : "text-danger",
                    )}
                  >
                    {gold.price_per_gram >= gold.previous_close_per_gram ? "+" : "−"}
                    {formatPercent(
                      Math.abs(
                        ((gold.price_per_gram - gold.previous_close_per_gram) / gold.previous_close_per_gram) * 100,
                      ),
                    )}
                  </span>
                ) : null}
              </div>
            ) : null}
            {store.stocks.slice(0, 6).map((stock) => {
              const change = stock.last_price - stock.previous_close;
              const changePct = stock.previous_close > 0 ? (change / stock.previous_close) * 100 : 0;
              return (
                <Link
                  key={stock.symbol}
                  href={`/investments/${stock.symbol}`}
                  className="flex shrink-0 snap-start items-center gap-2 rounded-xl border border-line/70 bg-surface-2 px-3 py-2 transition-colors hover:border-primary/40"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ink">{stock.symbol}</p>
                    <p className="tabular text-sm font-semibold text-ink">{format(stock.last_price)}</p>
                  </div>
                  <span className={cn("tabular text-xs font-medium", change >= 0 ? "text-primary" : "text-danger")}>
                    {change >= 0 ? "+" : "−"}
                    {formatPercent(Math.abs(changePct))}
                  </span>
                </Link>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {gold ? `Emas ${formatDateTimeID(gold.fetched_at)}` : null}
            {gold && store.stocks.length > 0 ? " · " : ""}
            {store.stocks.length > 0
              ? `Saham ${
                  marketSymbols.some((symbol) => store.stocks.find((s) => s.symbol === symbol)?.price_source === "mock")
                    ? "simulasi"
                    : "harga pasar"
                }`
              : ""}
          </p>
        </section>
      ) : null}

      <section aria-label="Grafik" className="space-y-3">
        <div className="grid gap-3 lg:grid-cols-3">
          <ChartCard
            className="lg:col-span-2"
            title={t("Kekayaan bersih 90 hari")}
            summary={
              data.history.length > 0
                ? `Kekayaan bersih ${format(data.history[data.history.length - 1].net_worth)}.`
                : "Belum ada snapshot."
            }
            table={
              <table className="w-full min-w-[420px] text-left text-xs">
                <thead className="text-muted-foreground">
                  <tr className="border-b border-line">
                    <th className="py-2 pr-3 font-medium">{t("Tanggal")}</th>
                    <th className="py-2 pr-3 text-right font-medium">{t("Kekayaan bersih")}</th>
                    <th className="py-2 text-right font-medium">{t("Saham")}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...data.history]
                    .reverse()
                    .slice(0, 14)
                    .map((row) => (
                      <tr key={row.snapshot_date} className="border-b border-line/60">
                        <td className="py-2 pr-3 text-muted-foreground">{formatDateID(row.snapshot_date)}</td>
                        <td className="py-2 pr-3 text-right">
                          <Money value={row.net_worth} />
                        </td>
                        <td className="py-2 text-right">
                          <Money value={row.investments_total} />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            }
          >
            {data.history.length > 0 ? (
              <NetWorthChart data={data.netWorthPoints} />
            ) : (
              <EmptyState title={t("Belum ada snapshot")} className="h-[260px]" />
            )}
          </ChartCard>

          <ChartCard
            title={t("Pengeluaran per kategori")}
            summary={`Total ${format(totalExpense)}.`}
            table={
              <table className="w-full text-left text-xs">
                <thead className="text-muted-foreground">
                  <tr className="border-b border-line">
                    <th className="py-2 pr-3 font-medium">{t("Kategori")}</th>
                    <th className="py-2 pr-3 text-right font-medium">{t("Nominal")}</th>
                    <th className="py-2 text-right font-medium">{t("Porsi")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.breakdown.map((item) => (
                    <tr key={item.category_id} className="border-b border-line/60">
                      <td className="py-2 pr-3 text-ink">{item.name}</td>
                      <td className="py-2 pr-3 text-right">
                        <Money value={item.amount} />
                      </td>
                      <td className="tabular py-2 text-right text-muted-foreground">{formatPercent(item.pct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            }
          >
            {donutData.length === 0 ? (
              <EmptyState title={t("Belum ada pengeluaran")} className="h-[230px]" />
            ) : (
              <>
                <DonutChart data={donutData} />
                <ul className="mt-3 space-y-2">
                  {donutData.map((item) => (
                    <li key={item.name} className="flex items-center gap-2 text-xs">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">{item.name}</span>
                      <span className="tabular font-medium text-ink">{format(item.value)}</span>
                      <span className="tabular w-12 text-right text-muted-foreground">
                        {totalExpense > 0 ? formatPercent((item.value / totalExpense) * 100) : "0,0%"}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </ChartCard>
        </div>

        <ChartCard
          title={t("Arus kas 6 bulan")}
          summary={t("Pemasukan dan pengeluaran bulanan.")}
          table={
            <table className="w-full min-w-[420px] text-left text-xs">
              <thead className="text-muted-foreground">
                <tr className="border-b border-line">
                  <th className="py-2 pr-3 font-medium">{t("Bulan")}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t("Pemasukan")}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t("Pengeluaran")}</th>
                  <th className="py-2 text-right font-medium">{t("Arus kas")}</th>
                </tr>
              </thead>
              <tbody>
                {data.cashflow.map((point) => (
                  <tr key={point.key} className="border-b border-line/60">
                    <td className="py-2 pr-3 text-muted-foreground">{point.label}</td>
                    <td className="py-2 pr-3 text-right">
                      <Money value={point.income} />
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <Money value={point.expense} />
                    </td>
                    <td className={cn("py-2 text-right", point.net >= 0 ? "text-primary" : "text-danger")}>
                      <Money value={point.net} signed />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        >
          <CashflowChart data={data.cashflow} />
        </ChartCard>
      </section>

      <div className="grid gap-3 lg:grid-cols-3">
        <section className="card-panel min-w-0 p-4 sm:p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold tracking-tight text-ink">Transaksi terbaru</h2>
            <Link
              href="/transactions"
              className="inline-flex min-h-11 shrink-0 items-center text-xs font-medium text-primary hover:underline sm:min-h-0"
            >
              Semua
            </Link>
          </div>
          {data.recent.length === 0 ? (
            <EmptyState
              title="Belum ada transaksi"
              action={
                <Button type="button" size="sm" className="rounded-xl" onClick={() => openTransactionDialog()}>
                  <Plus className="size-4" aria-hidden="true" />
                  Tambah transaksi
                </Button>
              }
            />
          ) : (
            <ul className="divide-y divide-line">
              {data.recent.map((tx) => {
                const category = store.categories.find((item) => item.id === tx.category_id);
                const wallet = store.wallets.find((item) => item.id === tx.wallet_id);
                return (
                  <li key={tx.id} className="flex items-center gap-3 py-2.5">
                    <IconBadge
                      icon={
                        <DynamicIcon
                          name={tx.type === "transfer" ? "wallet" : category?.icon ?? "circle-ellipsis"}
                          className="size-4"
                        />
                      }
                      color={tx.type === "transfer" ? "#3B82F6" : category?.color ?? "#94A3B8"}
                      className="size-9 rounded-lg"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{tx.description}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {tx.type === "transfer"
                          ? `${getWalletName(store, tx.wallet_id)} ke ${getWalletName(store, tx.to_wallet_id)}`
                          : getCategoryName(store, tx.category_id)}{" "}
                        · {wallet?.name ?? "-"} · {formatDateShort(datePart(tx.occurred_at))}
                      </p>
                    </div>
                    <Money
                      value={tx.type === "expense" ? -tx.amount : tx.amount}
                      signed={tx.type !== "transfer"}
                      className={cn(
                        "text-sm font-semibold",
                        tx.type === "income"
                          ? "text-primary"
                          : tx.type === "expense"
                            ? "text-danger"
                            : "text-brand-blue",
                      )}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="card-panel flex min-w-0 flex-col p-4 sm:p-5">
          <h2 className="mb-3 text-sm font-semibold tracking-tight text-ink">Perlu perhatian</h2>
          {data.alerts.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line p-5 text-center">
              <CircleCheck className="size-5 text-primary" aria-hidden="true" />
              <p className="text-xs text-muted-foreground">Aman</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {data.alerts.slice(0, 5).map((alert) => (
                <li key={alert.id}>
                  <Link
                    href={alert.href}
                    className={cn(
                      "flex items-start gap-3 rounded-xl border p-3 transition-colors",
                      alert.severity === "danger"
                        ? "border-danger/30 bg-danger/10 hover:bg-danger/15"
                        : "border-warning/30 bg-warning/10 hover:bg-warning/15",
                    )}
                  >
                    {alertIcon(alert)}
                    <span className="min-w-0 space-y-0.5">
                      <span className="block text-sm font-medium text-ink">{alert.title}</span>
                      <span className="block text-xs text-muted-foreground">{alert.description}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="card-panel min-w-0 p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold tracking-tight text-ink">Target tabungan</h2>
            <Link
              href="/saving-goals"
              className="inline-flex min-h-11 shrink-0 items-center text-xs font-medium text-primary hover:underline sm:min-h-0"
            >
              Semua
            </Link>
          </div>
          {data.goals.length === 0 ? (
            <EmptyState title="Belum ada target" />
          ) : (
            <ul className="space-y-4">
              {data.goals.map((progress) => (
                <li key={progress.goal.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/saving-goals/${progress.goal.id}`}
                      className="truncate text-sm font-medium text-ink hover:text-primary"
                    >
                      {progress.goal.name}
                    </Link>
                    <StatusBadge tone={goalStatusTone(progress.status_label)}>{progress.status_label}</StatusBadge>
                  </div>
                  <ProgressLine value={progress.progress_pct} color={progress.goal.color} label={progress.goal.name} />
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="tabular">
                      <Money value={progress.saved} /> / <Money value={progress.goal.target_amount} />
                    </span>
                    <span className="tabular font-medium text-ink">{formatPercent(progress.progress_pct)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card-panel min-w-0 p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold tracking-tight text-ink">Portofolio</h2>
            <Link
              href="/investments"
              className="inline-flex min-h-11 shrink-0 items-center text-xs font-medium text-primary hover:underline sm:min-h-0"
            >
              Detail
            </Link>
          </div>
          {data.portfolio.holdings.length === 0 ? (
            <EmptyState title="Belum ada saham" />
          ) : (
            <div className="space-y-3">
              <div>
                <p className="tabular text-2xl font-bold tracking-tight text-ink">
                  <Money value={data.portfolio.market_value} />
                </p>
                <p
                  className={cn(
                    "tabular mt-1 flex items-center gap-1 text-xs font-medium",
                    data.portfolio.unrealized_pl >= 0 ? "text-primary" : "text-danger",
                  )}
                >
                  {data.portfolio.unrealized_pl >= 0 ? (
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  ) : (
                    <ArrowDownRight className="size-3.5" aria-hidden="true" />
                  )}
                  <Money value={data.portfolio.unrealized_pl} signed /> (
                  {formatPercent(data.portfolio.unrealized_pl_pct)})
                </p>
                {data.portfolio.holdings.some((holding) => holding.price_source === "mock") ? (
                  <p className="mt-1 text-xs text-muted-foreground">Harga simulasi</p>
                ) : null}
              </div>
              <ul className="space-y-1.5 border-t border-line pt-3 text-xs">
                {data.portfolio.holdings.map((holding) => (
                  <li key={holding.symbol} className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">
                      <span className="font-medium text-ink">{holding.symbol}</span> · {holding.lots} lot
                    </span>
                    <Money
                      value={holding.unrealized_pl ?? 0}
                      signed
                      className={cn(
                        "font-medium",
                        (holding.unrealized_pl ?? 0) >= 0 ? "text-primary" : "text-danger",
                      )}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
