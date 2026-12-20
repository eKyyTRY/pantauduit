"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, IconBadge, PageHeader, SegmentedControl, StatusBadge } from "@/components/controls";
import { KpiCard } from "@/components/kpi-card";
import { Money, useMoney } from "@/components/money";
import { ChartCard, WalletBalanceChart } from "@/components/charts";
import { DynamicIcon } from "@/components/icons";
import { EmptyState, PageSkeleton } from "@/components/states";
import { useTransactionDialog } from "@/components/app/transaction-dialog";
import { WalletDialog } from "@/components/app/wallet-dialog";
import { useStore } from "@/lib/store";
import {
  D,
  getCategoryName,
  getWalletBalanceHistory,
  getWalletName,
  roundMoney,
} from "@/lib/finance";
import {
  datePart,
  daysBetween,
  formatDateID,
  monthLabelFromKey,
  todayISO,
} from "@/lib/format";
import { WALLET_TYPE_LABELS } from "@/lib/validation";
import { cn } from "@/lib/utils";
import type { Transaction, TransactionType } from "@/lib/types";

const PAGE_SIZE = 10;
const RANGE_DAYS = { "1m": 30, "3m": 90, "6m": 180 } as const;
type RangeKey = keyof typeof RANGE_DAYS | "all";

export default function WalletDetailPage() {
  const params = useParams<{ id: string }>();
  const walletId = typeof params.id === "string" ? params.id : params.id?.[0] ?? "";
  const { store, ready, archiveWallet } = useStore();
  const { format } = useMoney();
  const { openTransactionDialog } = useTransactionDialog();

  const [range, setRange] = useState<RangeKey>("1m");
  const [typeFilter, setTypeFilter] = useState<"all" | TransactionType>("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [editOpen, setEditOpen] = useState(false);

  const wallet = store.wallets.find((item) => item.id === walletId);

  const walletTransactions = useMemo(() => {
    return store.transactions
      .filter((tx) => tx.wallet_id === walletId || tx.to_wallet_id === walletId)
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at) || b.created_at.localeCompare(a.created_at));
  }, [store.transactions, walletId]);

  const history = useMemo(() => {
    if (!wallet) return [];
    if (range !== "all") return getWalletBalanceHistory(store, walletId, RANGE_DAYS[range]);
    const today = todayISO();
    const dates = [
      datePart(wallet.created_at),
      ...walletTransactions.map((tx) => datePart(tx.occurred_at)),
    ].filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date));
    const earliest = dates.sort()[0] ?? today;
    const days = Math.min(Math.max(daysBetween(earliest, today) + 1, 30), 1830);
    return getWalletBalanceHistory(store, walletId, days);
  }, [store, wallet, walletId, range, walletTransactions]);

  if (!ready) return <PageSkeleton />;

  if (!wallet) {
    return (
      <div className="space-y-6">
        <PageHeader title="Dompet tidak ditemukan" backHref="/wallets" />
        <EmptyState
          title="Dompet tidak ditemukan"
          description="Dompet mungkin sudah dihapus. Kembali ke daftar dompet untuk memilih dompet lain."
          action={
            <Link
              href="/wallets"
              className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Kembali ke Dompet
            </Link>
          }
        />
      </div>
    );
  }

  const inflow = roundMoney(
    walletTransactions
      .filter((tx) => tx.type === "income" && tx.wallet_id === wallet.id)
      .reduce((sum, tx) => sum.plus(D(tx.amount)), D(0)),
  );
  const outflow = roundMoney(
    walletTransactions
      .filter((tx) => tx.type === "expense" && tx.wallet_id === wallet.id)
      .reduce((sum, tx) => sum.plus(D(tx.amount)), D(0)),
  );

  const monthOptions = Array.from(new Set(walletTransactions.map((tx) => tx.occurred_at.slice(0, 7)))).sort().reverse();
  const filtered = walletTransactions
    .filter((tx) => typeFilter === "all" || tx.type === typeFilter)
    .filter((tx) => monthFilter === "all" || tx.occurred_at.slice(0, 7) === monthFilter);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const rangeLabel =
    range === "1m" ? "1 bulan" : range === "3m" ? "3 bulan" : range === "6m" ? "6 bulan" : "seluruh riwayat";
  const firstPoint = history[0];
  const lastPoint = history[history.length - 1];
  const historyChange = firstPoint && lastPoint ? roundMoney(D(lastPoint.balance).minus(firstPoint.balance)) : 0;

  const amountForWallet = (tx: Transaction): { value: number; signed: boolean; tone: string; label: string } => {
    if (tx.type === "income") return { value: tx.amount, signed: true, tone: "text-primary", label: "Pemasukan" };
    if (tx.type === "expense") return { value: -tx.amount, signed: true, tone: "text-danger", label: "Pengeluaran" };
    if (tx.wallet_id === wallet.id) {
      return { value: -tx.amount, signed: true, tone: "text-brand-blue", label: "Transfer keluar" };
    }
    return { value: tx.amount, signed: true, tone: "text-brand-blue", label: "Transfer masuk" };
  };

  const handleArchive = () => {
    const result = archiveWallet(wallet.id, !wallet.is_archived);
    if (result.ok) toast.success(result.message ?? "Dompet diperbarui.");
    else toast.error(result.error ?? "Dompet gagal diperbarui.");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        backHref="/wallets"
        title={wallet.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>
              {WALLET_TYPE_LABELS[wallet.type]}
              {wallet.institution ? ` · ${wallet.institution}` : ""}
              {wallet.account_number_last4 ? ` · •••• ${wallet.account_number_last4}` : ""}
            </span>
            {wallet.is_default ? <StatusBadge tone="success">Default</StatusBadge> : null}
            {wallet.is_archived ? <StatusBadge tone="neutral">Arsip</StatusBadge> : null}
          </span>
        }
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-xl border-line"
              onClick={() => openTransactionDialog({ type: "transfer", presetWalletId: wallet.id })}
            >
              <ArrowLeftRight className="size-4" aria-hidden="true" />
              Transfer
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-xl border-line"
              onClick={() => setEditOpen(true)}
            >
              <Pencil className="size-4" aria-hidden="true" />
              Edit
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-xl border-line"
              onClick={handleArchive}
            >
              {wallet.is_archived ? (
                <ArchiveRestore className="size-4" aria-hidden="true" />
              ) : (
                <Archive className="size-4" aria-hidden="true" />
              )}
              {wallet.is_archived ? "Aktifkan" : "Arsipkan"}
            </Button>
          </>
        }
      />

      {wallet.is_archived ? (
        <p className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
          Dompet ini diarsipkan: tidak dihitung dalam total saldo dan tidak muncul di form transaksi baru. Riwayat
          transaksi tetap tersimpan dan tampil di laporan.
        </p>
      ) : null}

      <section aria-label="Ringkasan dompet" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          featured
          label="Saldo Saat Ini"
          value={<Money value={wallet.current_balance} />}
          sublabel={wallet.is_archived ? "Tidak dihitung dalam total saldo aktif" : "Dihitung dalam total saldo aktif"}
        />
        <KpiCard label="Saldo Awal" value={<Money value={wallet.initial_balance} />} sublabel="Nilai awal saat dompet dibuat" />
        <KpiCard
          label="Total Pemasukan"
          value={<Money value={inflow} />}
          sublabel="Seluruh pemasukan ke dompet ini"
        />
        <KpiCard
          label="Total Pengeluaran"
          value={<Money value={outflow} />}
          sublabel="Seluruh pengeluaran dari dompet ini"
        />
      </section>

      <ChartCard
        title={`Bagaimana saldo ${wallet.name} bergerak?`}
        description={`Riwayat saldo ${rangeLabel}. Transfer masuk dan keluar ikut memengaruhi saldo.`}
        summary={
          history.length > 0
            ? `Saldo ${format(lastPoint?.balance ?? 0)} pada ${formatDateID(lastPoint?.date)}. Perubahan ${format(historyChange)} dibanding awal periode.`
            : "Belum ada riwayat saldo."
        }
        actions={
          <SegmentedControl
            ariaLabel="Rentang riwayat saldo"
            value={range}
            onChange={(next) => setRange(next)}
            options={[
              { value: "1m", label: "1M" },
              { value: "3m", label: "3M" },
              { value: "6m", label: "6M" },
              { value: "all", label: "ALL" },
            ]}
          />
        }
        table={
          <table className="w-full min-w-[280px] text-left text-xs">
            <thead className="text-muted-foreground">
              <tr className="border-b border-line">
                <th className="py-2 pr-3 font-medium">Tanggal</th>
                <th className="py-2 text-right font-medium">Saldo akhir hari</th>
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
                      <Money value={point.balance} />
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        }
      >
        <WalletBalanceChart data={history} color={wallet.color} />
        <p className="mt-2 text-xs text-muted-foreground">
          Perubahan saldo {rangeLabel}:{" "}
          <Money
            value={historyChange}
            signed
            className={cn("font-medium", historyChange >= 0 ? "text-primary" : "text-danger")}
          />{" "}
          · Saldo terakhir <Money value={wallet.current_balance} className="font-medium text-ink" />.
        </p>
      </ChartCard>

      <section className="card-panel p-4 sm:p-5">
        <div className="mb-4 flex flex-col gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-ink">Riwayat transaksi dompet</h2>
            <p className="text-xs text-muted-foreground">
              {walletTransactions.length} transaksi melibatkan dompet ini, termasuk transfer masuk dan keluar.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <SegmentedControl
              ariaLabel="Filter jenis transaksi dompet"
              value={typeFilter}
              onChange={(next) => {
                setTypeFilter(next);
                setPage(1);
              }}
              options={[
                { value: "all", label: "Semua" },
                { value: "income", label: "Pemasukan" },
                { value: "expense", label: "Pengeluaran" },
                { value: "transfer", label: "Transfer" },
              ]}
            />
            <Field label="Bulan" htmlFor="wallet-tx-month" className="sm:w-56">
              <select
                id="wallet-tx-month"
                className="field-base h-10"
                value={monthFilter}
                onChange={(event) => {
                  setMonthFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">Semua bulan</option>
                {monthOptions.map((key) => (
                  <option key={key} value={key}>
                    {monthLabelFromKey(key)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </div>

        {walletTransactions.length === 0 ? (
          <EmptyState
            title="Belum ada transaksi"
            description="Transaksi yang memakai dompet ini akan tampil di sini."
            action={
              <Button
                type="button"
                size="sm"
                className="rounded-xl"
                onClick={() => openTransactionDialog({ presetWalletId: wallet.id })}
              >
                Catat transaksi
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="Tidak ada transaksi yang cocok"
            description="Coba ubah filter jenis transaksi atau bulan."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl border-line"
                onClick={() => {
                  setTypeFilter("all");
                  setMonthFilter("all");
                  setPage(1);
                }}
              >
                Reset filter
              </Button>
            }
          />
        ) : (
          <>
            <ul className="divide-y divide-line">
              {pageRows.map((tx) => {
                const category = store.categories.find((item) => item.id === tx.category_id);
                const amount = amountForWallet(tx);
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
                        {formatDateID(tx.occurred_at)} ·{" "}
                        {tx.type === "transfer"
                          ? tx.wallet_id === wallet.id
                            ? `Transfer ke ${getWalletName(store, tx.to_wallet_id)}`
                            : `Transfer dari ${getWalletName(store, tx.wallet_id)}`
                          : getCategoryName(store, tx.category_id)}
                      </p>
                    </div>
                    <div className="text-right">
                      <Money value={amount.value} signed className={cn("block text-sm font-semibold", amount.tone)} />
                      <span className="block text-xs text-muted-foreground">{amount.label}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 flex flex-col items-center justify-between gap-3 border-t border-line pt-4 sm:flex-row">
              <p className="text-xs text-muted-foreground">
                Menampilkan {(safePage - 1) * PAGE_SIZE + 1} sampai {Math.min(safePage * PAGE_SIZE, filtered.length)} dari{" "}
                {filtered.length} transaksi
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-xl border-line"
                  disabled={safePage <= 1}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  Sebelumnya
                </Button>
                <span className="tabular text-xs text-muted-foreground">
                  {safePage} / {pageCount}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-xl border-line"
                  disabled={safePage >= pageCount}
                  onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
                >
                  Berikutnya
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </>
        )}
      </section>

      {editOpen ? <WalletDialog key={wallet.id} editing={wallet} onClose={() => setEditOpen(false)} /> : null}
    </div>
  );
}
