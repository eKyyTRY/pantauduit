"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { subDays, format as formatDate } from "date-fns";
import {
  ArrowDownRight,
  ArrowUpRight,
  Pencil,
  Plus,
  Star,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, PageHeader, SegmentedControl, StatusBadge } from "@/components/controls";
import { KpiCard } from "@/components/kpi-card";
import { Money, useMoney } from "@/components/money";
import { ChartCard, PriceHistoryChart } from "@/components/charts";
import { EmptyState, PageSkeleton } from "@/components/states";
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
} from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Dividend, PortfolioTransaction } from "@/lib/types";

type HistoryRange = "1M" | "3M" | "6M" | "1Y" | "ALL";
const RANGE_DAYS: Record<HistoryRange, number> = { "1M": 30, "3M": 90, "6M": 180, "1Y": 365, ALL: 730 };

export default function StockDetailPage() {
  const params = useParams<{ symbol: string }>();
  const rawSymbol = typeof params.symbol === "string" ? params.symbol : params.symbol?.[0] ?? "";
  const symbol = rawSymbol.toUpperCase();
  const { store, ready, deletePortfolioTransaction, deleteDividend, addWatchlist, removeWatchlist, entitlements } = useStore();
  const { format } = useMoney();

  const [range, setRange] = useState<HistoryRange>("3M");
  const [liveHistory, setLiveHistory] = useState<Array<{ date: string; close: number }> | null>(null);
  const [liveHistoryError, setLiveHistoryError] = useState<string | null>(null);
  const [ptxDialog, setPtxDialog] = useState<{ editing: PortfolioTransaction | null; presetType?: "buy" | "sell" } | null>(
    null,
  );
  const [divDialog, setDivDialog] = useState<{ editing: Dividend | null } | null>(null);
  const [deletePtx, setDeletePtx] = useState<PortfolioTransaction | null>(null);
  const [deleteDiv, setDeleteDiv] = useState<Dividend | null>(null);

  const stock = store.stocks.find((item) => item.symbol === symbol);
  useLiveMarket([symbol], true);

  useEffect(() => {
    if (stock?.price_source === "mock") return;
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      setLiveHistory(null);
      setLiveHistoryError(null);
      fetch(`/api/market/history?symbol=${encodeURIComponent(symbol)}&range=${range}`, { cache: "no-store" })
        .then((response) => {
          if (!response.ok) throw new Error("Riwayat harga gagal dimuat.");
          return response.json() as Promise<{ bars?: Array<{ date: string; close: number }> }>;
        })
        .then((payload) => {
          if (!cancelled) setLiveHistory(payload.bars ?? []);
        })
        .catch(() => {
          if (!cancelled) setLiveHistoryError("Riwayat harga dari penyedia belum tersedia. Menampilkan data lokal.");
        });
    };
    const timer = setTimeout(run, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [symbol, range, stock?.price_source]);

  const portfolio = calculatePortfolio(store);
  const holding = portfolio.holdings.find((item) => item.symbol === symbol);

  const history = (() => {
    if (liveHistory && liveHistory.length > 0) {
      return liveHistory.slice(-Math.min(liveHistory.length, RANGE_DAYS[range] + 5));
    }
    const cutoffDays = RANGE_DAYS[range];
    const cutoff = formatDate(subDays(new Date(), cutoffDays), "yyyy-MM-dd");
    return store.stock_price_history
      .filter((bar) => bar.symbol === symbol && bar.trade_date >= cutoff)
      .sort((a, b) => a.trade_date.localeCompare(b.trade_date))
      .map((bar) => ({ date: bar.trade_date, close: bar.close }));
  })();

  const transactions = store.portfolio_transactions
    .filter((tx) => tx.symbol === symbol)
    .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date) || b.created_at.localeCompare(a.created_at));

  const dividends = store.dividends
    .filter((item) => item.symbol === symbol)
    .sort((a, b) => b.payment_date.localeCompare(a.payment_date));

  const watchItem = store.watchlist.find((item) => item.symbol === symbol);

  if (!ready) return <PageSkeleton />;

  if (!entitlements.portfolioTransactions && entitlements.maxWatchlist <= 0) {
    return (
      <div className="space-y-5">
        <PageHeader backHref="/investments" title="Investasi terkunci" />
        <LockedFeaturePage
          title="Detail saham terkunci"
          message={featureMessage(entitlements, "portofolio saham, watchlist, dan dividen")}
          entitlements={entitlements}
        />
      </div>
    );
  }

  if (!stock) {
    return (
      <div className="space-y-5">
        <PageHeader title="Saham tidak ditemukan" backHref="/investments" />
        <EmptyState
          icon={<TrendingUp className="size-5" aria-hidden="true" />}
          title={`Kode saham "${symbol || "-"}" tidak ada di master`}
          description=""
          action={
            <Link
              href="/investments"
              className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Kembali ke Investasi
            </Link>
          }
        />
      </div>
    );
  }

  const change = getStockPriceChange(stock);
  const stale = isQuoteStale(stock);
  const firstClose = history[0]?.close ?? null;
  const lastClose = history[history.length - 1]?.close ?? null;
  const periodChange = firstClose !== null && lastClose !== null ? roundMoney(D(lastClose).minus(firstClose)) : null;
  const periodChangePct =
    firstClose !== null && lastClose !== null && firstClose > 0
      ? ((lastClose - firstClose) / firstClose) * 100
      : null;
  const heldStockCount = portfolio.holdings.filter((item) => item.lots > 0).length;
  const portfolioDenied = !entitlements.portfolioTransactions;
  const stockAtLimit = !hasCapacity(heldStockCount, entitlements.maxStocks);
  const buyDisabled = portfolioDenied || (!holding && stockAtLimit);
  const portfolioLimitMessage = portfolioDenied
    ? featureMessage(entitlements, "transaksi portofolio saham")
    : limitMessage(entitlements, "saham di portofolio", entitlements.maxStocks);
  const dividendsDenied = !entitlements.dividends;
  const dividendsLimitMessage = featureMessage(entitlements, "dividen dan P/L realisasi");
  const watchlistAtLimit = !watchItem && !hasCapacity(store.watchlist.length, entitlements.maxWatchlist);
  const watchlistLimitMessage = limitMessage(entitlements, "watchlist saham", entitlements.maxWatchlist);
  const dividendTotal = roundMoney(dividends.reduce((sum, item) => sum.plus(D(item.amount)), D(0)));

  const handleWatchToggle = async () => {
    if (watchItem) {
      const result = await removeWatchlist(watchItem.id);
      if (result.ok) toast.success(result.message ?? "Saham dihapus dari watchlist.");
      else toast.error(result.error ?? "Gagal menghapus dari watchlist.");
    } else {
      const result = await addWatchlist(symbol, "");
      if (result.ok) toast.success(result.message ?? "Saham ditambahkan ke watchlist.");
      else toast.error(result.error ?? "Gagal menambahkan ke watchlist.");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        backHref="/investments"
        title={`${stock.symbol} · ${stock.name}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="neutral">{stock.exchange}</StatusBadge>
            <StatusBadge tone="neutral">{stock.sector}</StatusBadge>
            {stock.price_source === "mock" ? <StatusBadge tone="neutral">Harga simulasi</StatusBadge> : <StatusBadge tone="info">Harga penyedia</StatusBadge>}
            {stale ? <StatusBadge tone="warning">Data tertunda</StatusBadge> : null}
          </span>
        }
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-xl border-line"
              disabled={watchlistAtLimit}
              title={watchlistAtLimit ? watchlistLimitMessage : undefined}
              onClick={() => void handleWatchToggle()}
            >
              <Star className={cn("size-4", watchItem && "fill-warning text-warning")} aria-hidden="true" />
              {watchItem ? "Hapus dari watchlist" : "Tambah ke watchlist"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-xl border-line"
              onClick={() => setPtxDialog({ editing: null, presetType: "sell" })}
              disabled={!holding || portfolioDenied}
            >
              Jual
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
              Beli
            </Button>
          </>
        }
      />

      {portfolioDenied || buyDisabled || dividendsDenied || watchlistAtLimit ? (
        <UpgradeNotice
          message={
            portfolioDenied
              ? portfolioLimitMessage
              : buyDisabled
                ? portfolioLimitMessage
                : dividendsDenied
                  ? dividendsLimitMessage
                  : watchlistLimitMessage
          }
          compact
        />
      ) : null}

      <section aria-label="Harga saham" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard
          featured
          label="Harga Terkini"
          value={<Money value={stock.last_price} />}
          sublabel={
            <span className="tabular">
              {change.pct >= 0 ? "+" : "−"}
              {formatPercent(Math.abs(change.pct))}
            </span>
          }
        />
        <KpiCard
          label="Perubahan Harian"
          value={
            <span
              className={cn(
                "tabular flex items-center gap-1",
                change.change >= 0 ? "text-primary" : "text-danger",
              )}
            >
              {change.change >= 0 ? (
                <ArrowUpRight className="size-6" aria-hidden="true" />
              ) : (
                <ArrowDownRight className="size-6" aria-hidden="true" />
              )}
              <Money value={change.change} signed />
            </span>
          }
          sublabel={<span className="tabular">vs {formatNumber(stock.previous_close)}</span>}
        />
        <KpiCard
          label="Waktu Pembaruan"
          value={<span className="text-lg">{formatDateTimeID(stock.last_price_at)}</span>}
          sublabel={stock.price_source === "mock" ? "Harga simulasi" : stale ? "Data tertunda" : "Harga terkini"}
        />
        <KpiCard
          className="col-span-2 sm:col-span-1"
          label="Posisi Anda"
          value={
            holding ? (
              <span className="tabular">{formatLots(holding.lots)}</span>
            ) : (
              <span className="text-lg text-muted-foreground">Belum dimiliki</span>
            )
          }
          sublabel={
            holding ? (
              <span className="tabular">
                Avg cost <Money value={holding.avg_cost_per_share} /> · Nilai pasar{" "}
                <Money value={holding.market_value ?? holding.cost_basis} />
              </span>
            ) : (
              "Catat pembelian untuk mulai memantau posisi"
            )
          }
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard
          className="lg:col-span-2"
          title={`Bagaimana pergerakan harga ${stock.symbol} dalam ${range === "1M" ? "1 bulan" : range === "3M" ? "3 bulan" : range === "6M" ? "6 bulan" : range === "1Y" ? "1 tahun" : "seluruh periode"} terakhir?`}
          description={
            stock.price_source === "mock"
              ? "Riwayat harga simulasi deterministik per hari perdagangan."
              : liveHistory
                ? "Riwayat harga penutupan harian dari penyedia data pasar."
                : liveHistoryError ?? "Riwayat harga penutupan harian dari penyedia data pasar."
          }
          summary={
            history.length > 0
              ? `Harga penutupan terakhir ${format(lastClose ?? 0)} dari ${history.length} hari perdagangan. Perubahan periode ${periodChange !== null ? format(periodChange, { signed: true }) : "-"}.`
              : "Belum ada riwayat harga untuk rentang ini."
          }
          actions={
            <SegmentedControl
              ariaLabel="Rentang riwayat harga"
              value={range}
              onChange={setRange}
              options={[
                { value: "1M", label: "1M" },
                { value: "3M", label: "3M" },
                { value: "6M", label: "6M" },
                { value: "1Y", label: "1Y" },
                { value: "ALL", label: "ALL" },
              ]}
            />
          }
          table={
            <table className="w-full min-w-[280px] text-left text-xs">
              <thead className="text-muted-foreground">
                <tr className="border-b border-line">
                  <th className="py-2 pr-3 font-medium">Tanggal</th>
                  <th className="py-2 text-right font-medium">Harga penutupan</th>
                </tr>
              </thead>
              <tbody>
                {[...history]
                  .reverse()
                  .slice(0, 30)
                  .map((point) => (
                    <tr key={point.date} className="border-b border-line/60">
                      <td className="py-2 pr-3 text-muted-foreground">{formatDateID(point.date)}</td>
                      <td className="py-2 text-right">
                        <Money value={point.close} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          }
        >
          {history.length < 2 ? (
            <EmptyState
              title="Riwayat harga belum tersedia"
              description="Belum ada cukup data harga untuk rentang ini. Coba rentang yang lebih panjang atau perbarui harga."
              className="h-[260px]"
            />
          ) : (
            <>
              <PriceHistoryChart data={history} />
              <p className="mt-2 text-xs text-muted-foreground">
                {formatDateID(history[0].date)} – {formatDateID(history[history.length - 1].date)} · Perubahan periode{" "}
                {periodChange !== null ? (
                  <>
                    <Money
                      value={periodChange}
                      signed
                      className={cn("font-medium", periodChange >= 0 ? "text-primary" : "text-danger")}
                    />{" "}
                    ({periodChangePct === null ? "-" : `${periodChangePct >= 0 ? "+" : "−"}${formatPercent(Math.abs(periodChangePct))}`})
                  </>
                ) : (
                  "-"
                )}
              </p>
            </>
          )}
        </ChartCard>

        <section className="card-panel min-w-0 p-5">
          <div className="mb-4 space-y-1">
            <h2 className="text-sm font-semibold tracking-tight text-ink">Perusahaan</h2>
            <p className="text-xs text-muted-foreground">Data master saham yang tersedia di PantauDuit.</p>
          </div>
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
              <dt className="text-xs text-muted-foreground">Nama perusahaan</dt>
              <dd className="text-right font-medium text-ink">{stock.name}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
              <dt className="text-xs text-muted-foreground">Kode saham</dt>
              <dd className="tabular font-semibold text-ink">{stock.symbol}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
              <dt className="text-xs text-muted-foreground">Bursa</dt>
              <dd className="text-right font-medium text-ink">{stock.exchange}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
              <dt className="text-xs text-muted-foreground">Sektor</dt>
              <dd className="text-right font-medium text-ink">{stock.sector}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
              <dt className="text-xs text-muted-foreground">Penutupan sebelumnya</dt>
              <dd className="text-right font-medium text-ink">
                <Money value={stock.previous_close} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-xs text-muted-foreground">Mata uang</dt>
              <dd className="text-right font-medium text-ink">{stock.currency}</dd>
            </div>
          </dl>
          {holding ? (
            <div className="mt-4 rounded-xl border border-line bg-surface-2/60 p-3.5">
              <h3 className="mb-2 text-xs font-semibold text-ink">Ringkasan posisi</h3>
              <dl className="space-y-1.5 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Lots dimiliki</dt>
                  <dd className="tabular font-medium text-ink">{formatLots(holding.lots)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Avg cost per lembar</dt>
                  <dd className="font-medium text-ink">
                    <Money value={holding.avg_cost_per_share} />
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Biaya perolehan</dt>
                  <dd className="font-medium text-ink">
                    <Money value={holding.cost_basis} />
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Nilai pasar</dt>
                  <dd className="font-medium text-ink">
                    <Money value={holding.market_value ?? holding.cost_basis} />
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Unrealized P/L</dt>
                  <dd
                    className={cn(
                      "tabular font-semibold",
                      (holding.unrealized_pl ?? 0) >= 0 ? "text-primary" : "text-danger",
                    )}
                  >
                    <Money value={holding.unrealized_pl ?? 0} signed /> (
                    {holding.unrealized_pl_pct === null ? "-" : formatPercent(holding.unrealized_pl_pct)})
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Realized P/L</dt>
                  <dd
                    className={cn(
                      "tabular font-medium",
                      holding.realized_pl >= 0 ? "text-primary" : "text-danger",
                    )}
                  >
                    <Money value={holding.realized_pl} signed />
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Bobot portofolio</dt>
                  <dd className="tabular font-medium text-ink">{formatPercent(holding.weight_pct)}</dd>
                </div>
              </dl>
              {holding.price_source === "cost_basis" ? (
                <p className="mt-2 text-xs text-warning">
                  Harga tidak tersedia sehingga nilai pasar memakai biaya perolehan.
                </p>
              ) : null}
            </div>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-line p-3 text-xs text-muted-foreground">
              Anda belum memiliki {stock.symbol}. Catat pembelian untuk melihat posisi, P/L, dan riwayat di sini.
            </p>
          )}
        </section>
      </div>

      <div className={dividendsDenied ? "grid gap-4" : "grid gap-4 lg:grid-cols-2"}>
        <section className="card-panel min-w-0 p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold tracking-tight text-ink">Riwayat transaksi</h2>
              <p className="text-xs text-muted-foreground">{transactions.length} transaksi tercatat.</p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-xl border-line"
              disabled={buyDisabled}
              title={buyDisabled ? portfolioLimitMessage : undefined}
              onClick={() => setPtxDialog({ editing: null, presetType: "buy" })}
            >
              <Plus className="size-4" aria-hidden="true" />
              Transaksi
            </Button>
          </div>
          {transactions.length === 0 ? (
            <EmptyState
              title="Belum ada transaksi"
              description={`Belum ada pembelian atau penjualan ${stock.symbol}.`}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b border-line">
                    <th className="py-2 pr-3 font-medium">Tanggal</th>
                    <th className="py-2 pr-3 font-medium">Jenis</th>
                    <th className="py-2 pr-3 text-right font-medium">Lots</th>
                    <th className="py-2 pr-3 text-right font-medium">Harga</th>
                    <th className="py-2 pr-3 text-right font-medium">Total</th>
                    <th className="py-2 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((tx) => {
                    const gross = D(tx.lots).mul(100).mul(tx.price_per_share);
                    const total = tx.type === "buy" ? roundMoney(gross.plus(tx.fee)) : roundMoney(gross.minus(tx.fee));
                    return (
                      <tr key={tx.id} className="border-b border-line/60">
                        <td className="py-2.5 pr-3 text-muted-foreground">{formatDateID(tx.transaction_date)}</td>
                        <td className="py-2.5 pr-3">
                          <StatusBadge tone={tx.type === "buy" ? "info" : "success"}>
                            {tx.type === "buy" ? "Beli" : "Jual"}
                          </StatusBadge>
                        </td>
                        <td className="tabular py-2.5 pr-3 text-right">{formatNumber(tx.lots)}</td>
                        <td className="py-2.5 pr-3 text-right">
                          <Money value={tx.price_per_share} />
                        </td>
                        <td className="py-2.5 pr-3 text-right font-medium text-ink">
                          <Money value={total} />
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                              aria-label={`Ubah transaksi ${tx.transaction_date}`}
                              onClick={() => setPtxDialog({ editing: tx })}
                            >
                              <Pencil className="size-4" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-11 text-muted-foreground hover:text-danger sm:size-9"
                              aria-label={`Hapus transaksi ${tx.transaction_date}`}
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
            </div>
          )}
        </section>

        {!dividendsDenied ? (
        <section className="card-panel min-w-0 p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold tracking-tight text-ink">Dividen</h2>
              <p className="text-xs text-muted-foreground">
                Total dividen saham ini: <Money value={dividendTotal} className="font-semibold text-primary" /> ·{" "}
                {dividends.length} catatan.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-xl border-line"
              onClick={() => setDivDialog({ editing: null })}
            >
              <Plus className="size-4" aria-hidden="true" />
              Catat Dividen
            </Button>
          </div>
          {dividends.length === 0 ? (
            <EmptyState
              title="Belum ada dividen"
              description={`Catat dividen ${stock.symbol} yang Anda terima. Dividen menambah total return tanpa mengubah saldo dompet.`}
            />
          ) : (
            <ul className="divide-y divide-line">
              {dividends.map((dividend) => (
                <li key={dividend.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">{formatDateID(dividend.payment_date)}</p>
                    <p className="truncate text-xs text-muted-foreground">{dividend.note || "Dividen"}</p>
                  </div>
                  <Money value={dividend.amount} className="text-sm font-semibold text-primary" />
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                      aria-label={`Ubah dividen ${dividend.payment_date}`}
                      onClick={() => setDivDialog({ editing: dividend })}
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11 text-muted-foreground hover:text-danger sm:size-9"
                      aria-label={`Hapus dividen ${dividend.payment_date}`}
                      onClick={() => setDeleteDiv(dividend)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        ) : null}
      </div>

      <p className="text-xs text-muted-foreground">
        Bukan rekomendasi investasi. Kinerja masa lalu tidak menjamin hasil di masa depan. Harga simulasi bukan harga
        pasar nyata dan hanya untuk pengembangan.
      </p>

      {ptxDialog ? (
        <PortfolioTransactionDialog
          key={ptxDialog.editing?.id ?? `${symbol}-${ptxDialog.presetType ?? "buy"}`}
          editing={ptxDialog.editing}
          presetSymbol={symbol}
          presetType={ptxDialog.presetType}
          onClose={() => setPtxDialog(null)}
        />
      ) : null}

      {divDialog ? (
        <DividendDialog
          key={divDialog.editing?.id ?? `${symbol}-div`}
          editing={divDialog.editing}
          presetSymbol={symbol}
          onClose={() => setDivDialog(null)}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deletePtx)}
        onOpenChange={(open) => !open && setDeletePtx(null)}
        title="Hapus transaksi saham?"
        description={
          deletePtx
            ? `Transaksi ${deletePtx.type === "buy" ? "beli" : "jual"} ${symbol} ${formatLots(deletePtx.lots)} tanggal ${formatDateID(deletePtx.transaction_date)} akan dihapus. Seluruh posisi dihitung ulang; jika ada penjualan setelahnya yang menjadi tidak valid, penghapusan ditolak.`
            : ""
        }
        confirmLabel="Hapus transaksi"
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
        title="Hapus dividen?"
        description={
          deleteDiv
            ? `Dividen ${symbol} sebesar ${format(deleteDiv.amount)} tanggal ${formatDateID(deleteDiv.payment_date)} akan dihapus permanen.`
            : ""
        }
        confirmLabel="Hapus dividen"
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
    </div>
  );
}
