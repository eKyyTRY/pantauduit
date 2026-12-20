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
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconBadge, ProgressLine, goalStatusTone, StatusBadge } from "@/components/controls";
import { KpiCard } from "@/components/kpi-card";
import { Money, useMoney } from "@/components/money";
import { CashflowChart, ChartCard, DonutChart, NetWorthChart, type DonutDatum } from "@/components/charts";
import { DynamicIcon } from "@/components/icons";
import { EmptyState, PageSkeleton } from "@/components/states";
import { useTransactionDialog } from "@/components/app/transaction-dialog";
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
  WALLET_TYPE_LABELS,
} from "@/lib/validation";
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
import type { AlertItem } from "@/lib/types";

function greetingWib(): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jakarta", hour: "2-digit", hour12: false }).format(new Date()),
  );
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 19) return "Selamat sore";
  return "Selamat malam";
}

export default function DashboardPage() {
  const { store, ready, session, period, setPeriod, shiftPeriod, loadDemoData } = useStore();
  const { openTransactionDialog } = useTransactionDialog();
  const { format } = useMoney();

  const marketSymbols = useMemo(() => store.stocks.map((stock) => stock.symbol), [store.stocks]);
  useLiveMarket(marketSymbols, store.stocks.length > 0);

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

  const firstName = (session?.name ?? store.profile.full_name ?? "Pengguna").split(" ")[0];
  const periodLabel = formatMonthYear(period.year, period.month);
  const isEmpty =
    store.wallets.length === 0 &&
    store.transactions.length === 0 &&
    store.assets.length === 0 &&
    store.portfolio_transactions.length === 0 &&
    store.saving_goals.length === 0;

  if (isEmpty) {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-ink sm:text-2xl">{greetingWib()}, {firstName}!</h1>
          <p className="text-sm text-muted-foreground">Mulai catat keuangan Anda hari ini.</p>
        </div>
        <EmptyState
          icon={<DynamicIcon name="wallet" className="size-5" />}
          title="Belum ada data keuangan"
          description="Tambahkan dompet pertama untuk mulai mencatat, atau muat data contoh untuk melihat semua fitur dengan angka fiktif."
          action={
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link
                href="/wallets"
                className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                Tambah dompet pertama
              </Link>
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-xl border-line"
                onClick={() => {
                  loadDemoData();
                }}
              >
                Muat data contoh
              </Button>
            </div>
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

  const comparisonLabel = data.comparison.is_partial ? "vs periode setara bulan lalu" : "vs bulan lalu";

  const alertIcon = (alert: AlertItem) =>
    alert.severity === "danger" ? (
      <TriangleAlert className="size-4 shrink-0 text-danger" aria-hidden="true" />
    ) : alert.severity === "warning" ? (
      <TriangleAlert className="size-4 shrink-0 text-warning" aria-hidden="true" />
    ) : (
      <Info className="size-4 shrink-0 text-brand-blue" aria-hidden="true" />
    );

  const gold = store.gold_price;
  const goldAssets = store.assets.filter((asset) => asset.category === "gold");
  const goldValueTotal = goldAssets.reduce(
    (sum, asset) => (asset.current_value !== null ? sum + asset.current_value : sum),
    0,
  );

  return (
    <div className="space-y-6">
      {/* Greeting hero */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-ink sm:text-2xl">{greetingWib()}, {firstName}!</h1>
          <p className="text-sm text-muted-foreground">Berikut ringkasan keuangan Anda hari ini.</p>
        </div>
        <div className="flex items-center gap-2">
          {!data.periodIsCurrent ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-xl border-line"
              onClick={() => setPeriod(currentYearMonth())}
            >
              Ke bulan ini
            </Button>
          ) : null}
          <Button type="button" size="sm" className="h-10 rounded-xl px-3.5" onClick={() => openTransactionDialog()}>
            <Plus className="size-4" aria-hidden="true" />
            Tambah Transaksi
          </Button>
        </div>
      </div>

      {/* Kantong Anda — wallet cards */}
      <section aria-label="Kantong Anda">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Kantong Anda</h2>
          <Link href="/wallets" className="text-xs font-medium text-primary hover:underline">
            Kelola dompet
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Total saldo card */}
          <Link
            href="/wallets"
            className="card-panel group flex flex-col gap-2 p-4 transition-colors hover:border-primary/40"
          >
            <p className="text-xs text-muted-foreground">Total Saldo</p>
            <p className="tabular text-2xl font-bold text-ink">
              <Money value={data.walletsTotal} />
            </p>
            <p className="text-xs text-muted-foreground">{data.wallets.length} dompet aktif</p>
          </Link>
          {/* Individual wallets (up to 2) */}
          {data.wallets.slice(0, 2).map((wallet) => (
            <Link
              key={wallet.id}
              href={`/wallets/${wallet.id}`}
              className="card-panel group flex items-center gap-3 p-4 transition-colors hover:border-primary/40"
            >
              <IconBadge icon={<DynamicIcon name={wallet.icon} className="size-4" />} color={wallet.color} />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="truncate text-sm font-medium text-ink">{wallet.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {WALLET_TYPE_LABELS[wallet.type]}
                  {wallet.institution ? ` · ${wallet.institution}` : ""}
                </p>
              </div>
              <Money
                value={wallet.current_balance}
                className={cn("tabular text-sm font-semibold", wallet.current_balance < 0 ? "text-danger" : "text-ink")}
              />
            </Link>
          ))}
          {/* Gold card or placeholder */}
          {gold ? (
            <Link
              href="/investments?tab=gold"
              className="card-panel group flex items-center gap-3 p-4 transition-colors hover:border-warning/40"
            >
              <IconBadge icon={<DynamicIcon name="coins" className="size-4" />} color="#F59E0B" />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="truncate text-sm font-medium text-ink">Emas</p>
                <p className="truncate text-xs text-muted-foreground">
                  {format(gold.price_per_gram)}/gram
                  {goldAssets.length > 0 ? ` · ${goldAssets.length} aset` : ""}
                </p>
              </div>
              <div className="text-right">
                {goldAssets.length > 0 ? (
                  <Money value={goldValueTotal} className="tabular block text-sm font-semibold text-ink" />
                ) : null}
                <span
                  className={cn(
                    "tabular text-xs font-medium",
                    gold.previous_close_per_gram !== null && gold.price_per_gram >= gold.previous_close_per_gram
                      ? "text-primary"
                      : "text-danger",
                  )}
                >
                  {gold.previous_close_per_gram !== null
                    ? `${gold.price_per_gram >= gold.previous_close_per_gram ? "+" : "−"}${formatPercent(
                        Math.abs(
                          ((gold.price_per_gram - gold.previous_close_per_gram) / gold.previous_close_per_gram) * 100,
                        ),
                      )}`
                    : ""}
                </span>
              </div>
            </Link>
          ) : (
            <Link
              href="/assets"
              className="card-panel group flex items-center gap-3 p-4 transition-colors hover:border-primary/40"
            >
              <IconBadge icon={<DynamicIcon name="coins" className="size-4" />} color="#F59E0B" />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="truncate text-sm font-medium text-ink">Emas</p>
                <p className="truncate text-xs text-muted-foreground">Memuat harga emas...</p>
              </div>
            </Link>
          )}
        </div>
      </section>

      {/* Ringkasan Bulanan — period picker + KPIs */}
      <section aria-label="Ringkasan Bulanan" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-ink">Ringkasan Bulanan</h2>
            <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-0.5">
              <button
                type="button"
                className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-2 hover:text-ink"
                aria-label="Bulan sebelumnya"
                onClick={() => shiftPeriod(-1)}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              <span className="tabular px-2 text-xs font-medium text-ink">{periodLabel}</span>
              <button
                type="button"
                className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-2 hover:text-ink"
                aria-label="Bulan berikutnya"
                onClick={() => shiftPeriod(1)}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <Link href="/statistics" className="text-xs font-medium text-primary hover:underline">
            Statistik lengkap
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Pemasukan"
            value={<Money value={data.comparison.current.income} />}
            delta={{ value: data.comparison.income_delta_pct, label: comparisonLabel }}
            href="/transactions?type=income"
            sublabel={periodLabel}
          />
          <KpiCard
            label="Pengeluaran"
            value={<Money value={data.comparison.current.expense} />}
            delta={{ value: data.comparison.expense_delta_pct, label: comparisonLabel, goodWhenUp: false }}
            href="/transactions?type=expense"
            sublabel={periodLabel}
          />
          <KpiCard
            label="Arus Kas"
            value={<Money value={data.comparison.current.net} signed />}
            href="/statistics"
            sublabel={periodLabel}
          />
          <KpiCard
            label="Saving Rate"
            value={
              <span className="tabular">
                {data.comparison.current.saving_rate === null
                  ? "N/A"
                  : formatPercent(data.comparison.current.saving_rate)}
              </span>
            }
            sublabel={
              data.comparison.current.saving_rate !== null
                ? `${formatPercent(data.comparison.current.saving_rate)} dari pemasukan`
                : "Belum ada pemasukan"
            }
          />
        </div>
      </section>

      {/* Kekayaan Bersih featured card */}
      <section aria-label="Kekayaan Bersih">
        <KpiCard
          featured
          label="Kekayaan Bersih"
          value={<Money value={data.netWorth.total} />}
          sublabel={
            <span className="tabular">
              Dompet {format(data.netWorth.wallets)} · Aset {format(data.netWorth.assets)} · Saham{" "}
              {format(data.netWorth.portfolio)}
            </span>
          }
        />
      </section>

      {/* Live market strip */}
      {store.stocks.length > 0 || gold ? (
        <section aria-label="Pasar langsung" className="card-panel p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">Pasar Langsung</h2>
            <Link href="/investments" className="text-xs font-medium text-primary hover:underline">
              Detail investasi
            </Link>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {gold ? (
              <div className="flex shrink-0 items-center gap-2 rounded-xl border border-warning/20 bg-warning/5 px-3 py-2">
                <DynamicIcon name="coins" className="size-4 text-warning" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ink">Emas/gram</p>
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
                  className="flex shrink-0 items-center gap-2 rounded-xl border border-line bg-surface-2/50 px-3 py-2 transition-colors hover:border-primary/40"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ink">{stock.symbol}</p>
                    <p className="tabular text-sm font-semibold text-ink">{format(stock.last_price)}</p>
                  </div>
                  <span
                    className={cn(
                      "tabular text-xs font-medium",
                      change >= 0 ? "text-primary" : "text-danger",
                    )}
                  >
                    {change >= 0 ? "+" : "−"}
                    {formatPercent(Math.abs(changePct))}
                  </span>
                </Link>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {gold
              ? `Emas diperbarui ${formatDateTimeID(gold.fetched_at)}`
              : null}
            {gold && store.stocks.length > 0 ? " · " : ""}
            {store.stocks.length > 0
              ? `Saham ${store.stocks.some((s) => s.price_source === "mock") ? "simulasi" : "Yahoo Finance"}`
              : ""}
          </p>
        </section>
      ) : null}

      {/* Analisis Keuangan — charts */}
      <section aria-label="Analisis Keuangan" className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">Analisis Keuangan</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          <ChartCard
            className="lg:col-span-2"
            title="Bagaimana kekayaan bersih bergerak 90 hari terakhir?"
            description="Gabungan saldo dompet, aset non-kas, dan nilai pasar saham."
            summary={
              data.history.length > 0
                ? `Kekayaan bersih terakhir ${format(data.history[data.history.length - 1].net_worth)} dari ${data.history.length} snapshot harian.`
                : "Belum ada snapshot kekayaan bersih."
            }
            table={
              <table className="w-full min-w-[420px] text-left text-xs">
                <thead className="text-muted-foreground">
                  <tr className="border-b border-line">
                    <th className="py-2 pr-3 font-medium">Tanggal</th>
                    <th className="py-2 pr-3 text-right font-medium">Kekayaan bersih</th>
                    <th className="py-2 text-right font-medium">Saham</th>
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
              <EmptyState
                title="Belum ada snapshot kekayaan"
                description="Snapshot harian terbentuk otomatis setelah Anda mencatat transaksi, aset, atau portofolio."
                className="h-[260px]"
              />
            )}
          </ChartCard>

          <ChartCard
            title="Ke mana pengeluaran bulan ini pergi?"
            description={`Komposisi pengeluaran ${periodLabel}.`}
            summary={`Total pengeluaran ${format(totalExpense)} dengan ${data.breakdown.length} kategori.`}
            table={
              <table className="w-full text-left text-xs">
                <thead className="text-muted-foreground">
                  <tr className="border-b border-line">
                    <th className="py-2 pr-3 font-medium">Kategori</th>
                    <th className="py-2 pr-3 text-right font-medium">Nominal</th>
                    <th className="py-2 text-right font-medium">Porsi</th>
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
              <EmptyState
                title="Belum ada pengeluaran"
                description={`Catat pengeluaran pertama di ${periodLabel}.`}
                className="h-[230px]"
              />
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
          title="Apakah pemasukan menutup pengeluaran 6 bulan terakhir?"
          description="Transfer antardompet tidak dihitung sebagai pemasukan atau pengeluaran."
          summary="Grafik batang pemasukan dan pengeluaran bulanan selama enam bulan terakhir."
          table={
            <table className="w-full min-w-[420px] text-left text-xs">
              <thead className="text-muted-foreground">
                <tr className="border-b border-line">
                  <th className="py-2 pr-3 font-medium">Bulan</th>
                  <th className="py-2 pr-3 text-right font-medium">Pemasukan</th>
                  <th className="py-2 pr-3 text-right font-medium">Pengeluaran</th>
                  <th className="py-2 text-right font-medium">Arus kas</th>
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

      {/* Transaksi Terbaru + Perlu Perhatian */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card-panel p-5 lg:col-span-2">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-ink">Transaksi Terbaru</h2>
              <p className="text-xs text-muted-foreground">Lima transaksi terakhir yang dicatat.</p>
            </div>
            <Link href="/transactions" className="text-xs font-medium text-primary hover:underline">
              Lihat semua
            </Link>
          </div>
          {data.recent.length === 0 ? (
            <EmptyState
              title="Belum ada transaksi"
              description="Catat pengeluaran pertama Anda agar dashboard terisi."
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
                  <li key={tx.id} className="flex items-center gap-3 py-3">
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

        <section className="card-panel flex flex-col p-5">
          <div className="mb-4 space-y-1">
            <h2 className="text-sm font-semibold text-ink">Perlu Perhatian</h2>
            <p className="text-xs text-muted-foreground">Peringatan otomatis dari data bulan berjalan.</p>
          </div>
          {data.alerts.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line p-5 text-center">
              <CircleCheck className="size-6 text-primary" aria-hidden="true" />
              <p className="text-sm font-medium text-ink">Tidak ada yang perlu perhatian</p>
              <p className="text-xs text-muted-foreground">
                Tidak ada pengeluaran berlebih, lonjakan kategori, atau target yang mendekati tenggat.
              </p>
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

      {/* Target Tabungan + Portofolio ringkas */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card-panel p-5">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-ink">Target Tabungan</h2>
              <p className="text-xs text-muted-foreground">Progres target terdekat.</p>
            </div>
            <Link href="/saving-goals" className="text-xs font-medium text-primary hover:underline">
              Lihat semua
            </Link>
          </div>
          {data.goals.length === 0 ? (
            <EmptyState title="Belum ada target" description="Buat target tabungan pertama Anda." />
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
                      <Money value={progress.saved} /> dari <Money value={progress.goal.target_amount} />
                    </span>
                    <span className="tabular font-medium text-ink">{formatPercent(progress.progress_pct)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card-panel p-5">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-ink">Ringkasan Portofolio</h2>
              <p className="text-xs text-muted-foreground">
                {data.portfolio.holdings.length} saham dimiliki
                {data.portfolio.holdings.some((holding) => holding.price_source === "mock")
                  ? " · Harga simulasi"
                  : ""}
              </p>
            </div>
            <Link href="/investments" className="text-xs font-medium text-primary hover:underline">
              Detail
            </Link>
          </div>
          {data.portfolio.holdings.length === 0 ? (
            <EmptyState title="Belum ada saham" description="Catat transaksi beli di halaman Investasi." />
          ) : (
            <div className="space-y-3">
              <div>
                <p className="text-xs text-muted-foreground">Nilai pasar</p>
                <p className="tabular text-2xl font-bold text-ink">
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
                  {formatPercent(data.portfolio.unrealized_pl_pct)}) unrealized P/L
                </p>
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

      <p className="text-xs text-muted-foreground">
        Periode aktif: {periodLabel}. Data terakhir dihitung {formatDateID(todayISO())} (Asia/Jakarta).
      </p>
    </div>
  );
}
