"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { format as formatDate, parseISO, subDays } from "date-fns";
import {
  ArrowDownRight,
  ArrowUpRight,
  Pencil,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog, Field, PageHeader, SegmentedControl, StatusBadge } from "@/components/controls";
import { ModernSelect } from "@/components/modern-select";
import { KpiCard } from "@/components/kpi-card";
import { Money, useMoney } from "@/components/money";
import { ChartCard, DonutChart, PortfolioPerformanceChart, PriceHistoryChart, type DonutDatum } from "@/components/charts";
import { EmptyState, PageSkeleton } from "@/components/states";
import { StockPicker } from "@/components/stock-picker";
import { DividendDialog, PortfolioTransactionDialog } from "@/components/app/investment-dialogs";
import { LockedFeaturePage, UpgradeNotice } from "@/components/plan-gate";
import { featureMessage, hasCapacity, limitMessage } from "@/lib/entitlements";
import { useStore } from "@/lib/store";
import { useLiveMarket } from "@/lib/use-market-sync";
import { D, roundMoney } from "@/lib/finance";
import { calculatePortfolio, getStockPriceChange, isQuoteStale } from "@/lib/portfolio";
import {
  formatDateID,
  formatDateTimeID,
  formatLots,
  formatNumber,
  formatPercent,
  todayISO,
} from "@/lib/format";
import { PALETTE } from "@/lib/validation";
import { cn } from "@/lib/utils";
import type { Dividend, PortfolioTransaction, Stock } from "@/lib/types";
import { useI18n } from "@/lib/i18n";

type TabKey = "portfolio" | "watchlist" | "transactions" | "dividends" | "gold";
type PerfRange = "1m" | "3m" | "6m" | "1y" | "all";
type GoldRange = "1M" | "3M" | "6M" | "1Y" | "ALL";
const PERF_DAYS: Record<Exclude<PerfRange, "all">, number> = { "1m": 30, "3m": 90, "6m": 180, "1y": 365 };

function PriceBadges({ stock, source, stale }: { stock?: Stock; source?: string; stale?: boolean }) {
  const { t } = useI18n();
  return (
    <span className="flex flex-wrap items-center gap-1">
      {source === "cost_basis" ? (
        <StatusBadge tone="warning">{t("Harga perolehan")}</StatusBadge>
      ) : source === "mock" || stock?.price_source === "mock" ? (
        <StatusBadge tone="neutral">{t("Harga simulasi")}</StatusBadge>
      ) : (
        <StatusBadge tone="info">{t("Harga penyedia")}</StatusBadge>
      )}
      {stale ? <StatusBadge tone="warning">{t("Data tertunda")}</StatusBadge> : null}
    </span>
  );
}

export default function InvestmentsPage() {
  const { t } = useI18n();
  const { store, ready, deletePortfolioTransaction, deleteDividend, addWatchlist, removeWatchlist, entitlements } =
    useStore();
  const { format } = useMoney();

  const [tab, setTab] = useState<TabKey>("portfolio");
  const [perfRange, setPerfRange] = useState<PerfRange>("3m");
  const [goldRange, setGoldRange] = useState<GoldRange>("3M");
  const [goldHistory, setGoldHistory] = useState<Array<{ date: string; close: number }>>([]);
  const [goldHistoryLoading, setGoldHistoryLoading] = useState(false);
  const [goldHistoryError, setGoldHistoryError] = useState<string | null>(null);

  const marketSymbols = useMemo(() => {
    const symbols = new Set<string>();
    for (const tx of store.portfolio_transactions) symbols.add(tx.symbol);
    for (const item of store.watchlist) symbols.add(item.symbol);
    return Array.from(symbols);
  }, [store.portfolio_transactions, store.watchlist]);
  const trackedSymbols = useMemo(() => new Set(marketSymbols), [marketSymbols]);
  const liveMarket = useLiveMarket(marketSymbols, true);

  const [ptxDialog, setPtxDialog] = useState<{
    editing: PortfolioTransaction | null;
    presetSymbol?: string;
    presetType?: "buy" | "sell";
  } | null>(null);
  const [divDialog, setDivDialog] = useState<{ editing: Dividend | null; presetSymbol?: string } | null>(null);
  const [deletePtx, setDeletePtx] = useState<PortfolioTransaction | null>(null);
  const [deleteDiv, setDeleteDiv] = useState<Dividend | null>(null);

  const [watchSymbol, setWatchSymbol] = useState("");
  const [watchNote, setWatchNote] = useState("");
  const [removeWatchTarget, setRemoveWatchTarget] = useState<{ id: string; symbol: string } | null>(null);

  const [txSymbolFilter, setTxSymbolFilter] = useState("all");
  const [txTypeFilter, setTxTypeFilter] = useState<"all" | "buy" | "sell">("all");
  const [txStart, setTxStart] = useState("");
  const [txEnd, setTxEnd] = useState("");

  useEffect(() => {
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      setGoldHistoryLoading(true);
      setGoldHistoryError(null);
      fetch(`/api/market/gold/history?range=${goldRange}`, { cache: "no-store" })
        .then((response) => {
          if (!response.ok) throw new Error("Riwayat harga emas gagal dimuat.");
          return response.json() as Promise<{ points?: Array<{ date: string; close: number }> }>;
        })
        .then((payload) => {
          if (!cancelled) setGoldHistory(payload.points ?? []);
        })
        .catch(() => {
          if (!cancelled) setGoldHistoryError("Riwayat harga emas belum tersedia. Coba lagi nanti.");
        })
        .finally(() => {
          if (!cancelled) setGoldHistoryLoading(false);
        });
    };
    const timer = setTimeout(run, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [goldRange]);

  const portfolio = useMemo(() => calculatePortfolio(store), [store]);
  const stockMap = useMemo(() => new Map(store.stocks.map((stock) => [stock.symbol, stock])), [store.stocks]);

  const perfData = useMemo(() => {
    const rows = [...store.portfolio_snapshots].sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date));
    const cutoff =
      perfRange === "all"
        ? null
        : formatDate(subDays(parseISO(todayISO()), PERF_DAYS[perfRange]), "yyyy-MM-dd");
    return rows
      .filter((row) => cutoff === null || row.snapshot_date >= cutoff)
      .map((row) => ({ date: row.snapshot_date, market_value: row.market_value, cost_basis: row.cost_basis }));
  }, [store.portfolio_snapshots, perfRange]);

  const allocation: DonutDatum[] = portfolio.holdings.map((holding, index) => ({
    name: holding.symbol,
    value: holding.market_value ?? 0,
    color: PALETTE[index % PALETTE.length],
  }));

  const watchlistSorted = useMemo(
    () => [...store.watchlist].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [store.watchlist],
  );

  const watchedSymbols = useMemo(() => store.watchlist.map((item) => item.symbol), [store.watchlist]);
  const watchableCount = Math.max(store.stocks.length - watchedSymbols.length, 0);

  const filteredPtx = useMemo(() => {
    return store.portfolio_transactions
      .filter((tx) => txSymbolFilter === "all" || tx.symbol === txSymbolFilter)
      .filter((tx) => txTypeFilter === "all" || tx.type === txTypeFilter)
      .filter((tx) => !txStart || tx.transaction_date >= txStart)
      .filter((tx) => !txEnd || tx.transaction_date <= txEnd)
      .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date) || b.created_at.localeCompare(a.created_at));
  }, [store.portfolio_transactions, txSymbolFilter, txTypeFilter, txStart, txEnd]);

  const dividendsSorted = useMemo(
    () => [...store.dividends].sort((a, b) => b.payment_date.localeCompare(a.payment_date)),
    [store.dividends],
  );
  const dividendsBySymbol = useMemo(() => {
    const map = new Map<string, ReturnType<typeof D>>();
    for (const dividend of store.dividends) {
      map.set(dividend.symbol, (map.get(dividend.symbol) ?? D(0)).plus(D(dividend.amount)));
    }
    return Array.from(map.entries())
      .map(([symbol, total]) => ({ symbol, total: roundMoney(total) }))
      .sort((a, b) => b.total - a.total);
  }, [store.dividends]);

  if (!ready) return <PageSkeleton />;

  if (!entitlements.portfolioTransactions && entitlements.maxWatchlist <= 0) {
    return (
      <div className="space-y-5">
        <PageHeader title={t("Investasi")} description={t("Portofolio, watchlist, dan harga pasar.")} />
        <LockedFeaturePage
          title="Investasi terkunci"
          message={featureMessage(entitlements, "portofolio saham, watchlist, dan dividen")}
          entitlements={entitlements}
        />
      </div>
    );
  }

  const anyMock = store.stocks.some(
    (stock) => trackedSymbols.has(stock.symbol) && stock.price_source === "mock",
  );
  const latestUpdate = store.stocks
    .filter((stock) => trackedSymbols.has(stock.symbol))
    .map((stock) => stock.last_price_at)
    .filter(Boolean)
    .sort()
    .pop();
  const holdingSymbols = portfolio.holdings.map((holding) => holding.symbol);
  const heldStockCount = portfolio.holdings.filter((holding) => holding.lots > 0).length;
  const portfolioDenied = !entitlements.portfolioTransactions;
  const stockAtLimit = !hasCapacity(heldStockCount, entitlements.maxStocks);
  const buyDisabled = portfolioDenied || stockAtLimit;
  const portfolioLimitMessage = portfolioDenied
    ? featureMessage(entitlements, "transaksi portofolio saham")
    : limitMessage(entitlements, "saham di portofolio", entitlements.maxStocks);
  const dividendsDenied = !entitlements.dividends;
  const dividendsLimitMessage = featureMessage(entitlements, "dividen dan P/L realisasi");
  const watchlistAtLimit = !hasCapacity(store.watchlist.length, entitlements.maxWatchlist);
  const watchlistLimitMessage = limitMessage(entitlements, "watchlist saham", entitlements.maxWatchlist);

  const handleRefresh = async () => {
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

  const handleAddWatchlist = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!watchSymbol) {
      toast.error("Pilih saham dari hasil pencarian terlebih dahulu.");
      return;
    }
    const result = await addWatchlist(watchSymbol, watchNote);
    if (!result.ok) {
      toast.error(result.error ?? "Saham gagal ditambahkan.");
      return;
    }
    toast.success(result.message ?? "Saham ditambahkan ke watchlist.");
    setWatchSymbol("");
    setWatchNote("");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("Investasi")}
        description={t("Portofolio, watchlist, dan harga pasar.")}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-xl border-line"
              onClick={handleRefresh}
              disabled={liveMarket.syncing || liveMarket.cooldownLeft > 0}
            >
              <RefreshCw className={cn("size-4", liveMarket.syncing && "animate-spin")} aria-hidden="true" />
              {liveMarket.syncing ? "Memperbarui..." : liveMarket.cooldownLeft > 0 ? `Tunggu ${liveMarket.cooldownLeft} dtk` : "Refresh Harga"}
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-10 rounded-xl px-3.5"
              disabled={buyDisabled}
              title={buyDisabled ? portfolioLimitMessage : undefined}
              onClick={() => setPtxDialog({ editing: null, presetType: "buy" })}
            >
              <Plus className="size-4" aria-hidden="true" />
              Tambah transaksi
            </Button>
          </>
        }
      />

      {portfolioDenied || stockAtLimit ? <UpgradeNotice message={portfolioLimitMessage} compact /> : null}

      <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <StatusBadge tone={anyMock ? "neutral" : "info"}>
            {anyMock ? "Harga simulasi" : "Harga pasar"}
          </StatusBadge>
          <span>
            Update:{" "}
            <span className="font-medium text-ink">{liveMarket.lastSyncedAt ? formatDateTimeID(liveMarket.lastSyncedAt) : latestUpdate ? formatDateTimeID(latestUpdate) : "Belum ada"}</span>
          </span>
          {store.gold_price ? (
            <span className="hidden sm:inline">·</span>
          ) : null}
          {store.gold_price ? (
            <span>
              Emas: <span className="font-medium text-ink">{format(store.gold_price.price_per_gram)}/gram</span>
            </span>
          ) : null}
        </div>

      </div>

      <SegmentedControl
        ariaLabel="Tab investasi"
        value={tab}
        onChange={(next) => setTab(next as TabKey)}
        className="sm:w-auto"
        options={[
          { value: "portfolio", label: "Portofolio" },
          { value: "gold", label: "Emas" },
          { value: "watchlist", label: "Watchlist" },
          { value: "transactions", label: "Riwayat Transaksi" },
          ...(entitlements.dividends ? [{ value: "dividends", label: "Dividen" }] : []),
        ]}
      />

      {tab === "portfolio" ? (
        <>
          <section aria-label={t("Ringkasan portofolio")} className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
            <KpiCard
              featured
              label={t("Nilai Pasar")}
              value={<Money value={portfolio.market_value} />}
              sublabel={<span className="tabular">Modal {format(portfolio.cost_basis)}</span>}
            />
            <KpiCard
              label={t("Unrealized P/L")}
              value={
                <Money
                  value={portfolio.unrealized_pl}
                  signed
                  className={portfolio.unrealized_pl >= 0 ? "text-primary" : "text-danger"}
                />
              }
              sublabel={<span className="tabular">{formatPercent(portfolio.unrealized_pl_pct)}</span>}
            />
            {!dividendsDenied ? (
              <>
                <KpiCard
                  label={t("Realized P/L")}
                  value={
                    <Money
                      value={portfolio.realized_pl}
                      signed
                      className={portfolio.realized_pl >= 0 ? "text-primary" : "text-danger"}
                    />
                  }
                  sublabel="Setelah biaya jual"
                />
                <KpiCard
                  label={t("Total Dividen")}
                  value={<Money value={portfolio.dividends_total} />}
                  sublabel="Tercatat"
                />
                <KpiCard
                  label={t("Total Return")}
                  value={
                    <Money
                      value={portfolio.total_return}
                      signed
                      className={portfolio.total_return >= 0 ? "text-primary" : "text-danger"}
                    />
                  }
                  sublabel="Total P/L + dividen"
                />
              </>
            ) : null}
            <KpiCard
              className="col-span-2 sm:col-span-1"
              label={t("Perubahan Harian")}
              value={
                <Money
                  value={portfolio.daily_change}
                  signed
                  className={portfolio.daily_change >= 0 ? "text-primary" : "text-danger"}
                />
              }
              sublabel={
                <span className="tabular">
                  {portfolio.daily_change_pct >= 0 ? "+" : "−"}
                  {formatPercent(Math.abs(portfolio.daily_change_pct))}
                </span>
              }
            />
          </section>

          {portfolio.has_missing_price ? (
            <p className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
              Sebagian saham memakai harga perolehan.
            </p>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard
              className="lg:col-span-2"
              title={t("Performa portofolio")}
              summary={`Performa ${perfData.length} snapshot. Nilai pasar ${format(portfolio.market_value)}.`}
              actions={
                <SegmentedControl
                  ariaLabel="Rentang grafik performa"
                  value={perfRange}
                  onChange={setPerfRange}
                  options={[
                    { value: "1m", label: "1M" },
                    { value: "3m", label: "3M" },
                    { value: "6m", label: "6M" },
                    { value: "1y", label: "1Y" },
                    { value: "all", label: "ALL" },
                  ]}
                />
              }
              table={
                <table className="w-full min-w-[360px] text-left text-xs">
                  <thead className="text-muted-foreground">
                    <tr className="border-b border-line">
                      <th className="py-2 pr-3 font-medium">{t("Tanggal")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("Nilai pasar")}</th>
                      <th className="py-2 text-right font-medium">{t("Biaya perolehan")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...perfData]
                      .reverse()
                      .slice(0, 30)
                      .map((row) => (
                        <tr key={row.date} className="border-b border-line/60">
                          <td className="py-2 pr-3 text-muted-foreground">{formatDateID(row.date)}</td>
                          <td className="py-2 pr-3 text-right">
                            <Money value={row.market_value} />
                          </td>
                          <td className="py-2 text-right">
                            <Money value={row.cost_basis} />
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              }
            >
              {perfData.length < 2 ? (
                <EmptyState title={t("Belum ada snapshot")} className="h-[260px]" />
              ) : (
                <PortfolioPerformanceChart data={perfData} />
              )}
            </ChartCard>

            <ChartCard
              title={t("Alokasi")}
              summary={`Alokasi ${allocation.length} saham, total ${format(portfolio.market_value)}.`}
              table={
                <table className="w-full text-left text-xs">
                  <thead className="text-muted-foreground">
                    <tr className="border-b border-line">
                      <th className="py-2 pr-3 font-medium">{t("Saham")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("Nilai pasar")}</th>
                      <th className="py-2 text-right font-medium">{t("Bobot")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {portfolio.holdings.map((holding) => (
                      <tr key={holding.symbol} className="border-b border-line/60">
                        <td className="py-2 pr-3 text-ink">{holding.symbol}</td>
                        <td className="py-2 pr-3 text-right">
                          <Money value={holding.market_value ?? 0} />
                        </td>
                        <td className="tabular py-2 text-right text-muted-foreground">
                          {formatPercent(holding.weight_pct)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              }
            >
              {allocation.length === 0 ? (
                <EmptyState title={t("Belum ada saham")} className="h-[230px]" />
              ) : (
                <>
                  <DonutChart data={allocation} />
                  <ul className="mt-3 space-y-2">
                    {portfolio.holdings.map((holding, index) => (
                      <li key={holding.symbol} className="flex items-center gap-2 text-xs">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: PALETTE[index % PALETTE.length] }}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">{holding.symbol}</span>
                        <span className="tabular font-medium text-ink">{format(holding.market_value ?? 0)}</span>
                        <span className="tabular w-12 text-right text-muted-foreground">
                          {formatPercent(holding.weight_pct)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </ChartCard>
          </div>

          <section className="card-panel p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Kepemilikan")}</h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 rounded-xl border-line"
                onClick={() => setPtxDialog({ editing: null, presetType: "sell" })}
                disabled={holdingSymbols.length === 0 || portfolioDenied}
              >
                Jual saham
              </Button>
            </div>
            {portfolio.holdings.length === 0 ? (
              <EmptyState
                icon={<TrendingUp className="size-5" aria-hidden="true" />}
                title={t("Belum ada saham")}
                action={
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-xl"
                    disabled={buyDisabled}
                    title={buyDisabled ? portfolioLimitMessage : undefined}
                    onClick={() => setPtxDialog({ editing: null, presetType: "buy" })}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Beli saham
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] text-left text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b border-line">
                      <th className="py-2 pr-3 font-medium">{t("Saham")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("Lots")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("Avg cost")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("Harga terkini")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("Nilai pasar")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("Unrealized P/L")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("Realized P/L")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("Dividen")}</th>
                      <th className="py-2 text-right font-medium">{t("Bobot")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {portfolio.holdings.map((holding) => {
                      const stock = stockMap.get(holding.symbol);
                      const pl = holding.unrealized_pl ?? 0;
                      return (
                        <tr key={holding.symbol} className="border-b border-line/60 align-top">
                          <td className="py-3 pr-3">
                            <Link
                              href={`/investments/${holding.symbol}`}
                              className="font-semibold text-ink hover:text-primary"
                            >
                              {holding.symbol}
                            </Link>
                            <p className="text-xs text-muted-foreground">{holding.name}</p>
                            <div className="mt-1">
                              <PriceBadges stock={stock} source={holding.price_source} stale={holding.price_stale} />
                            </div>
                          </td>
                          <td className="tabular py-3 pr-3 text-right text-ink">{formatNumber(holding.lots)}</td>
                          <td className="py-3 pr-3 text-right">
                            <Money value={holding.avg_cost_per_share} />
                          </td>
                          <td className="py-3 pr-3 text-right">
                            <span className="tabular block">{holding.last_price !== null ? <Money value={holding.last_price} /> : "-"}</span>
                            {stock ? (
                              <span className="block text-xs text-muted-foreground">
                                {formatDateTimeID(stock.last_price_at)}
                              </span>
                            ) : null}
                          </td>
                          <td className="py-3 pr-3 text-right font-medium text-ink">
                            <Money value={holding.market_value ?? holding.cost_basis} />
                          </td>
                          <td
                            className={cn(
                              "tabular py-3 pr-3 text-right font-medium",
                              pl >= 0 ? "text-primary" : "text-danger",
                            )}
                          >
                            <span className="flex items-center justify-end gap-1">
                              {pl >= 0 ? (
                                <ArrowUpRight className="size-3.5" aria-hidden="true" />
                              ) : (
                                <ArrowDownRight className="size-3.5" aria-hidden="true" />
                              )}
                              <Money value={pl} signed />
                            </span>
                            <span className="block text-xs font-normal text-muted-foreground">
                              {holding.unrealized_pl_pct === null ? "-" : formatPercent(holding.unrealized_pl_pct)}
                            </span>
                          </td>
                          <td
                            className={cn(
                              "tabular py-3 pr-3 text-right",
                              holding.realized_pl >= 0 ? "text-primary" : "text-danger",
                            )}
                          >
                            <Money value={holding.realized_pl} signed />
                          </td>
                          <td className="py-3 pr-3 text-right">
                            <Money value={holding.dividends_total} />
                          </td>
                          <td className="tabular py-3 text-right text-muted-foreground">
                            {formatPercent(holding.weight_pct)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}

      {tab === "gold" ? <GoldTabContent goldRange={goldRange} setGoldRange={setGoldRange} goldHistory={goldHistory} goldHistoryLoading={goldHistoryLoading} goldHistoryError={goldHistoryError} /> : null}

      {tab === "watchlist" ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <section className="card-panel min-w-0 h-fit p-5">
            <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Tambah watchlist")}</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Cari kode atau nama perusahaan dari master saham. Watchlist tidak memengaruhi kepemilikan atau kekayaan
              bersih.
            </p>
            {watchlistAtLimit ? <UpgradeNotice message={watchlistLimitMessage} compact className="mt-4" /> : null}
            <form onSubmit={(event) => void handleAddWatchlist(event)} className="mt-4 space-y-3" noValidate>
              <Field
                label={t("Cari saham")}
                htmlFor="watch-symbol"
                hint={watchableCount === 0 ? "Semua sudah ada" : `${formatNumber(watchableCount)} saham`}
              >
                <StockPicker
                  id="watch-symbol"
                  stocks={store.stocks}
                  value={watchSymbol}
                  onChange={setWatchSymbol}
                  excludeSymbols={watchedSymbols}
                  placeholder={t("Contoh: BBCA atau Bank Central Asia")}
                  disabled={watchableCount === 0 || watchlistAtLimit}
                />
              </Field>
              <Field label={t("Catatan (opsional)")} htmlFor="watch-note">
                <Input
                  id="watch-note"
                  value={watchNote}
                  onChange={(event) => setWatchNote(event.target.value)}
                  placeholder={t("Contoh: Pantau dividen")}
                  maxLength={120}
                  className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                />
              </Field>
              <Button
                type="submit"
                className="h-10 w-full rounded-xl"
                disabled={watchableCount === 0 || watchlistAtLimit}
                title={watchlistAtLimit ? watchlistLimitMessage : undefined}
              >
                <Star className="size-4" aria-hidden="true" />
                Tambah ke watchlist
              </Button>
            </form>
          </section>

          <section className="card-panel min-w-0 p-4 sm:p-5 lg:col-span-2">
            <div className="mb-4 flex items-baseline gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Watchlist")}</h2>
              <span className="tabular text-xs text-muted-foreground">{store.watchlist.length}</span>
            </div>
            {watchlistSorted.length === 0 ? (
              <EmptyState title={t("Watchlist kosong")} />
            ) : (
              <ul className="divide-y divide-line">
                {watchlistSorted.map((item) => {
                  const stock = stockMap.get(item.symbol);
                  if (!stock) return null;
                  const change = getStockPriceChange(stock);
                  const stale = isQuoteStale(stock);
                  return (
                    <li key={item.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/investments/${stock.symbol}`}
                            className="text-sm font-semibold text-ink hover:text-primary"
                          >
                            {stock.symbol}
                          </Link>
                          <span className="truncate text-xs text-muted-foreground">{stock.name}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <PriceBadges stock={stock} stale={stale} />
                          <span>Update {formatDateTimeID(stock.last_price_at)}</span>
                        </div>
                        {item.note ? <p className="mt-1 text-xs text-muted-foreground">{item.note}</p> : null}
                      </div>
                      <div className="flex items-center justify-between gap-3 sm:justify-end">
                        <div className="text-right">
                          <Money value={stock.last_price} className="block text-sm font-semibold text-ink" />
                          <span
                            className={cn(
                              "tabular flex items-center justify-end gap-1 text-xs font-medium",
                              change.change >= 0 ? "text-primary" : "text-danger",
                            )}
                          >
                            {change.change >= 0 ? (
                              <ArrowUpRight className="size-3.5" aria-hidden="true" />
                            ) : (
                              <ArrowDownRight className="size-3.5" aria-hidden="true" />
                            )}
                            <Money value={change.change} signed /> ({change.pct >= 0 ? "+" : "−"}
                            {formatPercent(Math.abs(change.pct))})
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-11 text-muted-foreground hover:text-danger sm:size-9"
                          aria-label={`Hapus ${stock.symbol} dari watchlist`}
                          onClick={() => setRemoveWatchTarget({ id: item.id, symbol: stock.symbol })}
                        >
                          <X className="size-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      ) : null}

      {tab === "transactions" ? (
        <section className="card-panel p-4 sm:p-5">
          <div className="mb-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Riwayat transaksi")}</h2>
                <p className="text-xs text-muted-foreground">
                  {filteredPtx.length} dari {store.portfolio_transactions.length} transaksi. Ubah atau hapus menghitung
                  ulang seluruh posisi secara kronologis.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                className="h-9 rounded-xl"
                disabled={buyDisabled}
                title={buyDisabled ? portfolioLimitMessage : undefined}
                onClick={() => setPtxDialog({ editing: null, presetType: "buy" })}
              >
                <Plus className="size-4" aria-hidden="true" />
                Tambah
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label={t("Kode saham")} htmlFor="ptx-filter-symbol">
                <ModernSelect
                  id="ptx-filter-symbol"
                  className="h-10"
                  value={txSymbolFilter}
                  ariaLabel={t("Kode saham")}
                  onChange={setTxSymbolFilter}
                  options={[
                    { value: "all", label: t("Semua saham") },
                    ...store.stocks.map((stock) => ({ value: stock.symbol, label: stock.symbol })),
                  ]}
                />
              </Field>
              <Field label={t("Jenis")} htmlFor="ptx-filter-type">
                <ModernSelect
                  id="ptx-filter-type"
                  className="h-10"
                  value={txTypeFilter}
                  ariaLabel={t("Jenis")}
                  onChange={(next) => setTxTypeFilter(next as "all" | "buy" | "sell")}
                  options={[
                    { value: "all", label: t("Semua jenis") },
                    { value: "buy", label: t("Beli") },
                    { value: "sell", label: t("Jual") },
                  ]}
                />
              </Field>
              <Field label={t("Dari tanggal")} htmlFor="ptx-filter-start">
                <input
                  id="ptx-filter-start"
                  type="date"
                  className="field-base h-10"
                  value={txStart}
                  max={todayISO()}
                  onChange={(event) => setTxStart(event.target.value)}
                />
              </Field>
              <Field label={t("Sampai tanggal")} htmlFor="ptx-filter-end">
                <input
                  id="ptx-filter-end"
                  type="date"
                  className="field-base h-10"
                  value={txEnd}
                  max={todayISO()}
                  onChange={(event) => setTxEnd(event.target.value)}
                />
              </Field>
            </div>
          </div>

          {store.portfolio_transactions.length === 0 ? (
            <EmptyState
              title={t("Belum ada transaksi saham")}
              description={t("Catat transaksi saham pertama.")}
              action={
                <Button
                  type="button"
                  size="sm"
                  className="rounded-xl"
                  disabled={buyDisabled}
                  title={buyDisabled ? portfolioLimitMessage : undefined}
                  onClick={() => setPtxDialog({ editing: null, presetType: "buy" })}
                >
                  Tambah transaksi
                </Button>
              }
            />
          ) : filteredPtx.length === 0 ? (
            <EmptyState
              title={t("Tidak ada transaksi yang cocok")}
              description={t("Ubah filter.")}
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl border-line"
                  onClick={() => {
                    setTxSymbolFilter("all");
                    setTxTypeFilter("all");
                    setTxStart("");
                    setTxEnd("");
                  }}
                >
                  Reset filter
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b border-line">
                    <th className="py-2 pr-3 font-medium">{t("Tanggal")}</th>
                    <th className="py-2 pr-3 font-medium">{t("Saham")}</th>
                    <th className="py-2 pr-3 font-medium">{t("Jenis")}</th>
                    <th className="py-2 pr-3 text-right font-medium">{t("Lots")}</th>
                    <th className="py-2 pr-3 text-right font-medium">{t("Harga / lembar")}</th>
                    <th className="py-2 pr-3 text-right font-medium">{t("Biaya")}</th>
                    <th className="py-2 pr-3 text-right font-medium">{t("Total")}</th>
                    <th className="py-2 pr-3 font-medium">{t("Catatan")}</th>
                    <th className="py-2 text-right font-medium">{t("Aksi")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPtx.map((tx) => {
                    const gross = D(tx.lots).mul(100).mul(tx.price_per_share);
                    const total = tx.type === "buy" ? roundMoney(gross.plus(tx.fee)) : roundMoney(gross.minus(tx.fee));
                    const walletName = tx.wallet_id
                      ? store.wallets.find((wallet) => wallet.id === tx.wallet_id)?.name
                      : null;
                    return (
                      <tr key={tx.id} className="border-b border-line/60">
                        <td className="py-2.5 pr-3 text-muted-foreground">{formatDateID(tx.transaction_date)}</td>
                        <td className="py-2.5 pr-3">
                          <Link
                            href={`/investments/${tx.symbol}`}
                            className="font-semibold text-ink hover:text-primary"
                          >
                            {tx.symbol}
                          </Link>
                        </td>
                        <td className="py-2.5 pr-3">
                          <StatusBadge tone={tx.type === "buy" ? "info" : "success"}>
                            {tx.type === "buy" ? "Beli" : "Jual"}
                          </StatusBadge>
                        </td>
                        <td className="tabular py-2.5 pr-3 text-right text-ink">{formatNumber(tx.lots)}</td>
                        <td className="py-2.5 pr-3 text-right">
                          <Money value={tx.price_per_share} />
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <Money value={tx.fee} />
                        </td>
                        <td className="py-2.5 pr-3 text-right font-medium text-ink">
                          <Money value={total} />
                        </td>
                        <td className="max-w-[180px] py-2.5 pr-3 text-xs text-muted-foreground">
                          <span className="block truncate">{tx.note || "-"}</span>
                          {walletName ? (
                            <span className="block truncate text-muted-foreground/80">
                              {t("Dompet")}: {walletName}
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                              aria-label={`Ubah transaksi ${tx.symbol} ${tx.transaction_date}`}
                              onClick={() => setPtxDialog({ editing: tx })}
                            >
                              <Pencil className="size-4" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-11 text-muted-foreground hover:text-danger sm:size-9"
                              aria-label={`Hapus transaksi ${tx.symbol} ${tx.transaction_date}`}
                              onClick={() => setDeletePtx(tx)}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-muted-foreground">
                Total pembelian = lots × 100 × harga + biaya. Total penjualan = lots × 100 × harga − biaya.
              </p>
            </div>
          )}
        </section>
      ) : null}

      {tab === "dividends" && !dividendsDenied ? (
        <div className="space-y-4">
          {dividendsDenied ? <UpgradeNotice message={dividendsLimitMessage} compact /> : null}
          <section className="card-panel p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Dividen")}</h2>
                <p className="text-xs text-muted-foreground">
                  Total dividen seluruh saham: <Money value={portfolio.dividends_total} className="font-semibold text-ink" />.
                  Dividen tidak mengubah saldo dompet secara otomatis.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                className="h-9 rounded-xl"
                disabled={dividendsDenied}
                title={dividendsDenied ? dividendsLimitMessage : undefined}
                onClick={() => setDivDialog({ editing: null })}
              >
                <Plus className="size-4" aria-hidden="true" />
                Catat Dividen
              </Button>
            </div>
            {dividendsBySymbol.length === 0 ? (
              <EmptyState
                title={t("Belum ada dividen tercatat")}
                description={t("Catat dividen pertama.")}
                action={
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-xl"
                    disabled={dividendsDenied}
                    title={dividendsDenied ? dividendsLimitMessage : undefined}
                    onClick={() => setDivDialog({ editing: null })}
                  >
                    Catat dividen pertama
                  </Button>
                }
              />
            ) : (
              <div className="flex flex-wrap gap-2">
                {dividendsBySymbol.map((item) => (
                  <div
                    key={item.symbol}
                    className="flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs"
                  >
                    <Link
                      href={`/investments/${item.symbol}`}
                      className="font-semibold text-ink hover:text-primary"
                    >
                      {item.symbol}
                    </Link>
                    <Money value={item.total} className="font-medium text-primary" />
                  </div>
                ))}
              </div>
            )}
          </section>

          {store.dividends.length > 0 ? (
            <section className="card-panel p-4 sm:p-5">
              <h2 className="mb-4 text-sm font-semibold tracking-tight text-ink">{t("Riwayat dividen")}</h2>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b border-line">
                      <th className="py-2 pr-3 font-medium">{t("Tanggal bayar")}</th>
                      <th className="py-2 pr-3 font-medium">{t("Saham")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("Nominal bersih")}</th>
                      <th className="py-2 pr-3 font-medium">{t("Catatan")}</th>
                      <th className="py-2 text-right font-medium">{t("Aksi")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dividendsSorted.map((dividend) => (
                      <tr key={dividend.id} className="border-b border-line/60">
                        <td className="py-2.5 pr-3 text-muted-foreground">{formatDateID(dividend.payment_date)}</td>
                        <td className="py-2.5 pr-3">
                          <Link
                            href={`/investments/${dividend.symbol}`}
                            className="font-semibold text-ink hover:text-primary"
                          >
                            {dividend.symbol}
                          </Link>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-medium text-primary">
                          <Money value={dividend.amount} />
                        </td>
                        <td className="max-w-[220px] truncate py-2.5 pr-3 text-xs text-muted-foreground">
                          {dividend.note || "-"}
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                              aria-label={`Ubah dividen ${dividend.symbol} ${dividend.payment_date}`}
                              onClick={() => setDivDialog({ editing: dividend })}
                            >
                              <Pencil className="size-4" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-11 text-muted-foreground hover:text-danger sm:size-9"
                              aria-label={`Hapus dividen ${dividend.symbol} ${dividend.payment_date}`}
                              onClick={() => setDeleteDiv(dividend)}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      <p className="text-xs text-muted-foreground">
        Bukan rekomendasi investasi. Kinerja masa lalu tidak menjamin hasil di masa depan. Klik kode saham untuk melihat
        detail perusahaan, grafik harga, dan posisi Anda. Lots: {portfolio.holdings.map((h) => `${h.symbol} ${formatLots(h.lots)}`).join(", ") || "belum ada"}.
      </p>

      {ptxDialog ? (
        <PortfolioTransactionDialog
          key={ptxDialog.editing?.id ?? `${ptxDialog.presetSymbol ?? "new"}-${ptxDialog.presetType ?? "buy"}`}
          editing={ptxDialog.editing}
          presetSymbol={ptxDialog.presetSymbol}
          presetType={ptxDialog.presetType}
          onClose={() => setPtxDialog(null)}
        />
      ) : null}

      {divDialog ? (
        <DividendDialog
          key={divDialog.editing?.id ?? divDialog.presetSymbol ?? "new-div"}
          editing={divDialog.editing}
          presetSymbol={divDialog.presetSymbol}
          onClose={() => setDivDialog(null)}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deletePtx)}
        onOpenChange={(open) => !open && setDeletePtx(null)}
        title={t("Hapus transaksi saham?")}
        description={
          deletePtx
            ? `Transaksi ${deletePtx.type === "buy" ? "beli" : "jual"} ${deletePtx.symbol} ${formatLots(deletePtx.lots)} tanggal ${formatDateID(deletePtx.transaction_date)} akan dihapus. Seluruh posisi dihitung ulang; jika ada penjualan setelahnya yang menjadi tidak valid, penghapusan ditolak.`
            : ""
        }
        confirmLabel={t("Hapus transaksi")}
        onConfirm={() => {
          if (!deletePtx) return;
          const id = deletePtx.id;
          setDeletePtx(null);
          void (async () => {
            const result = await deletePortfolioTransaction(id);
            if (result.ok) toast.success(result.message ?? "Transaksi portofolio dihapus.");
            else toast.error(result.error ?? "Transaksi portofolio gagal dihapus.");
          })();
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteDiv)}
        onOpenChange={(open) => !open && setDeleteDiv(null)}
        title={t("Hapus dividen?")}
        description={
          deleteDiv
            ? `Dividen ${deleteDiv.symbol} sebesar ${format(deleteDiv.amount)} tanggal ${formatDateID(deleteDiv.payment_date)} akan dihapus permanen.`
            : ""
        }
        confirmLabel={t("Hapus dividen")}
        onConfirm={() => {
          if (!deleteDiv) return;
          const id = deleteDiv.id;
          setDeleteDiv(null);
          void (async () => {
            const result = await deleteDividend(id);
            if (result.ok) toast.success(result.message ?? "Dividen dihapus.");
            else toast.error(result.error ?? "Dividen gagal dihapus.");
          })();
        }}
      />

      <ConfirmDialog
        open={Boolean(removeWatchTarget)}
        onOpenChange={(open) => !open && setRemoveWatchTarget(null)}
        title={t("Hapus dari watchlist?")}
        description={
          removeWatchTarget
            ? `${removeWatchTarget.symbol} akan dihapus dari daftar pantau. Kepemilikan saham dan riwayat transaksi tidak terpengaruh.`
            : ""
        }
        confirmLabel={t("Hapus dari watchlist")}
        onConfirm={() => {
          if (!removeWatchTarget) return;
          const id = removeWatchTarget.id;
          setRemoveWatchTarget(null);
          void (async () => {
            const result = await removeWatchlist(id);
            if (result.ok) toast.success(result.message ?? "Saham dihapus dari watchlist.");
            else toast.error(result.error ?? "Gagal menghapus dari watchlist.");
          })();
        }}
      />
    </div>
  );
}

interface GoldTabContentProps {
  goldRange: GoldRange;
  setGoldRange: (range: GoldRange) => void;
  goldHistory: Array<{ date: string; close: number }>;
  goldHistoryLoading: boolean;
  goldHistoryError: string | null;
}

function GoldTabContent({ goldRange, setGoldRange, goldHistory, goldHistoryLoading, goldHistoryError }: GoldTabContentProps) {
  const { t } = useI18n();
  const { store } = useStore();
  const { format } = useMoney();
  const gold = store.gold_price;

  const change = gold && gold.previous_close_per_gram !== null
    ? gold.price_per_gram - gold.previous_close_per_gram
    : 0;
  const changePct = gold && gold.previous_close_per_gram && gold.previous_close_per_gram > 0
    ? (change / gold.previous_close_per_gram) * 100
    : 0;

  const goldAssets = store.assets.filter((asset) => asset.category === "gold");
  const autoGoldAssets = goldAssets.filter((asset) => asset.auto_valuation === true);
  const goldValueTotal = roundMoney(
    goldAssets.reduce((sum, asset) => (asset.current_value !== null ? sum.plus(D(asset.current_value)) : sum), D(0)),
  );

  return (
    <div className="space-y-5">
      <section aria-label={t("Ringkasan harga emas")} className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard
          featured
          label={t("Harga Emas / gram")}
          value={<Money value={gold?.price_per_gram ?? 0} />}
          sublabel={
            <span className="tabular flex flex-wrap items-center gap-2">
              {gold ? (
                <>
                  <span className={change >= 0 ? "text-primary" : "text-danger"}>
                    {change >= 0 ? "+" : "−"}{format(Math.abs(change))} ({changePct >= 0 ? "+" : "−"}{formatPercent(Math.abs(changePct))})
                  </span>
                  <StatusBadge tone={gold.source === "mock" ? "neutral" : "info"}>
                    {gold.source === "mock" ? "Simulasi" : "Harga pasar"}
                  </StatusBadge>
                </>
              ) : (
                <span className="text-muted-foreground">{t("Memuat harga emas\u2026")}</span>
              )}
            </span>
          }
        />
        <KpiCard
          label={t("Harga per ons (USD)")}
          value={<span className="tabular">${gold ? gold.price_per_ounce_usd.toLocaleString("en-US", { maximumFractionDigits: 2 }) : "-"}</span>}
          sublabel={<span className="tabular">Kurs USD/IDR {gold ? gold.usd_idr.toLocaleString("id-ID", { maximumFractionDigits: 0 }) : "-"}</span>}
        />
        <KpiCard
          label={t("Nilai Aset Emas")}
          value={<Money value={goldValueTotal} />}
          sublabel={`${goldAssets.length} aset emas tercatat${autoGoldAssets.length > 0 ? ` · ${autoGoldAssets.length} otomatis` : ""}`}
        />
        <KpiCard
          label={t("Diperbarui")}
          value={
            <span className="text-sm font-medium text-ink">
              {gold ? formatDateTimeID(gold.fetched_at) : "-"}
            </span>
          }
          sublabel={gold ? `Sumber: ${gold.source === "mock" ? "simulasi" : "harga pasar"}` : "Menunggu harga"}
        />
      </section>

      <ChartCard
        title={t("Harga emas")}
        summary={`Riwayat harga emas ${goldHistory.length} titik rentang ${goldRange}.`}
        actions={
          <SegmentedControl
            ariaLabel="Rentang grafik emas"
            value={goldRange}
            onChange={setGoldRange}
            options={[
              { value: "1M", label: "1M" },
              { value: "3M", label: "3M" },
              { value: "6M", label: "6M" },
              { value: "1Y", label: "1Y" },
              { value: "ALL", label: "ALL" },
            ]}
          />
        }
      >
        {goldHistoryError ? (
          <EmptyState title={t("Riwayat belum tersedia")} description={goldHistoryError} className="h-[260px]" />
        ) : goldHistoryLoading ? (
          <PageSkeleton />
        ) : goldHistory.length < 2 ? (
          <EmptyState
            title={t("Belum ada data historis")}
            description=""
            className="h-[260px]"
          />
        ) : (
          <PriceHistoryChart data={goldHistory} />
        )}
      </ChartCard>

      <section className="card-panel p-4 sm:p-5">
        <div className="mb-4 space-y-1">
          <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Emas Anda")}</h2>
          <p className="text-xs text-muted-foreground">
            Aset emas dengan valuasi otomatis dihitung ulang setiap kali harga emas diperbarui.
          </p>
        </div>
        {goldAssets.length === 0 ? (
          <EmptyState
            title={t("Belum ada aset emas")}
            description={t("Tambahkan aset emas di halaman Aset.")}
            action={
              <Link href="/assets">
                <Button type="button" size="sm" className="rounded-xl">
                  <Plus className="size-4" aria-hidden="true" />
                  Tambah aset emas
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b border-line">
                  <th className="py-2 pr-3 font-medium">{t("Nama")}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t("Jumlah (gram)")}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t("Harga/gram")}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t("Nilai saat ini")}</th>
                  <th className="py-2 pr-3 font-medium">{t("Status")}</th>
                  <th className="py-2 text-right font-medium">{t("Diperbarui")}</th>
                </tr>
              </thead>
              <tbody>
                {goldAssets.map((asset) => {
                  const perGram = gold ? gold.price_per_gram : null;
                  const estimated =
                    perGram !== null ? roundMoney(D(perGram).mul(D(asset.quantity))) : null;
                  return (
                    <tr key={asset.id} className="border-b border-line/60">
                      <td className="py-3 pr-3">
                        <span className="font-medium text-ink">{asset.name}</span>
                        <p className="text-xs text-muted-foreground">Perolehan {formatDateID(asset.purchase_date)}</p>
                      </td>
                      <td className="tabular py-3 pr-3 text-right text-ink">
                        {formatNumber(asset.quantity)}
                      </td>
                      <td className="tabular py-3 pr-3 text-right text-muted-foreground">
                        {perGram !== null ? format(perGram) : "-"}
                      </td>
                      <td className="tabular py-3 pr-3 text-right font-medium text-ink">
                        <Money value={asset.current_value ?? estimated ?? 0} />
                      </td>
                      <td className="py-3 pr-3">
                        {asset.auto_valuation ? (
                          <StatusBadge tone="info">{t("Otomatis")}</StatusBadge>
                        ) : (
                          <StatusBadge tone="neutral">{t("Manual")}</StatusBadge>
                        )}
                      </td>
                      <td className="py-3 text-right text-xs text-muted-foreground">
                        {asset.valuation_updated_at ? formatDateTimeID(asset.valuation_updated_at) : "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="text-xs text-muted-foreground">
        Harga emas mengikuti harga spot dunia yang dikonversi ke Rupiah memakai kurs USD/IDR.
        Bukan rekomendasi investasi.
      </p>
    </div>
  );
}
