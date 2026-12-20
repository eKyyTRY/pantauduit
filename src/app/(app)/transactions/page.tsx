"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Filter,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  ConfirmDialog,
  Field,
  IconBadge,
  PageHeader,
  SegmentedControl,
} from "@/components/controls";
import { EmptyState, PageSkeleton } from "@/components/states";
import { Money } from "@/components/money";
import { DynamicIcon } from "@/components/icons";
import { useTransactionDialog } from "@/components/app/transaction-dialog";
import { useStore } from "@/lib/store";
import { D, getCategoryName, getWalletName, roundMoney } from "@/lib/finance";
import { datePart, formatDateID, monthLabelFromKey } from "@/lib/format";
import { PAYMENT_METHOD_LABELS } from "@/lib/validation";
import { cn } from "@/lib/utils";
import type { Transaction, TransactionType } from "@/lib/types";

const PAGE_SIZE = 10;

export default function TransactionsPage() {
  const { store, ready, deleteTransaction } = useStore();
  const { openTransactionDialog } = useTransactionDialog();

  const [type, setType] = useState<TransactionType>("expense");
  const [search, setSearch] = useState("");
  const [walletFilter, setWalletFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [pageState, setPageState] = useState<{ key: string; page: number }>({ key: "", page: 1 });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const queryType = params.get("type");
    const querySearch = params.get("search");
    const queryCategory = params.get("category");
    const queryWallet = params.get("wallet");
    // Filter awal dibaca dari query string setelah mount karena window tidak tersedia saat SSR.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (queryType === "income" || queryType === "expense" || queryType === "transfer") setType(queryType);
    if (querySearch) setSearch(querySearch);
    if (queryCategory) setCategoryFilter(queryCategory);
    if (queryWallet) setWalletFilter(queryWallet);
  }, []);

  const filterKey = `${type}|${search}|${walletFilter}|${categoryFilter}|${monthFilter}`;
  const page = pageState.key === filterKey ? pageState.page : 1;
  const changePage = (updater: (current: number) => number) => {
    setPageState({ key: filterKey, page: Math.max(1, updater(page)) });
  };

  const categories = useMemo(
    () => store.categories.filter((category) => category.type === type),
    [store.categories, type],
  );
  const walletOptions = store.wallets;
  const monthOptions = useMemo(
    () =>
      Array.from(new Set(store.transactions.map((tx) => tx.occurred_at.slice(0, 7))))
        .sort()
        .reverse(),
    [store.transactions],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return store.transactions
      .filter((tx) => tx.type === type)
      .filter(
        (tx) =>
          walletFilter === "all" ||
          tx.wallet_id === walletFilter ||
          (tx.type === "transfer" && tx.to_wallet_id === walletFilter),
      )
      .filter((tx) => categoryFilter === "all" || tx.category_id === categoryFilter)
      .filter((tx) => monthFilter === "all" || tx.occurred_at.slice(0, 7) === monthFilter)
      .filter(
        (tx) =>
          !query ||
          tx.description.toLowerCase().includes(query) ||
          getCategoryName(store, tx.category_id).toLowerCase().includes(query) ||
          getWalletName(store, tx.wallet_id).toLowerCase().includes(query) ||
          getWalletName(store, tx.to_wallet_id).toLowerCase().includes(query),
      )
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at) || b.created_at.localeCompare(a.created_at));
  }, [store, type, search, walletFilter, categoryFilter, monthFilter]);

  if (!ready) return <PageSkeleton />;

  const total = roundMoney(filtered.reduce((sum, tx) => sum.plus(D(tx.amount)), D(0)));
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const groups: Array<{ date: string; rows: Transaction[] }> = [];
  for (const tx of pageRows) {
    const date = datePart(tx.occurred_at);
    const last = groups[groups.length - 1];
    if (last && last.date === date) last.rows.push(tx);
    else groups.push({ date, rows: [tx] });
  }

  const totalAll = store.transactions.filter((tx) => tx.type === type).length;

  const resetFilters = () => {
    setSearch("");
    setWalletFilter("all");
    setCategoryFilter("all");
    setMonthFilter("all");
  };

  const filterControls = (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Cari transaksi" htmlFor="tx-filter-search">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            id="tx-filter-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Deskripsi, kategori, dompet"
            className="h-10 rounded-xl border-line bg-surface-2 pl-9 pr-3 text-sm text-ink"
          />
        </div>
      </Field>
      <Field label="Dompet" htmlFor="tx-filter-wallet">
        <select
          id="tx-filter-wallet"
          className="field-base h-10"
          value={walletFilter}
          onChange={(event) => setWalletFilter(event.target.value)}
        >
          <option value="all">Semua dompet</option>
          {walletOptions.map((wallet) => (
            <option key={wallet.id} value={wallet.id}>
              {wallet.name}
              {wallet.is_archived ? " (arsip)" : ""}
            </option>
          ))}
        </select>
      </Field>
      {type !== "transfer" ? (
        <Field label="Kategori" htmlFor="tx-filter-category">
          <select
            id="tx-filter-category"
            className="field-base h-10"
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
          >
            <option value="all">Semua kategori</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <Field label="Bulan" htmlFor="tx-filter-month">
        <select
          id="tx-filter-month"
          className="field-base h-10"
          value={monthFilter}
          onChange={(event) => setMonthFilter(event.target.value)}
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
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transaksi"
        description="Catat pemasukan, pengeluaran, dan transfer antardompet. Transfer tidak dihitung sebagai pemasukan atau pengeluaran."
        actions={
          <Button type="button" size="sm" className="h-10 rounded-xl px-3.5" onClick={() => openTransactionDialog()}>
            <Plus className="size-4" aria-hidden="true" />
            Tambah Transaksi
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedControl
          ariaLabel="Jenis transaksi"
          value={type}
          onChange={(next) => {
            setType(next);
            setCategoryFilter("all");
          }}
          options={[
            { value: "expense", label: "Pengeluaran" },
            { value: "income", label: "Pemasukan" },
            { value: "transfer", label: "Transfer" },
          ]}
        />
        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <p className="text-xs text-muted-foreground">
            {filtered.length} transaksi
            {filtered.length > 0 ? (
              <>
                {" "}
                · Total{" "}
                <Money
                  value={total}
                  className={cn(
                    "font-semibold",
                    type === "expense" ? "text-danger" : type === "income" ? "text-primary" : "text-brand-blue",
                  )}
                />
              </>
            ) : null}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-10 rounded-xl border-line md:hidden"
            onClick={() => setFiltersOpen(true)}
          >
            <Filter className="size-4" aria-hidden="true" />
            Filter
          </Button>
        </div>
      </div>

      <div className="card-panel hidden p-4 md:block">{filterControls}</div>

      <div className="card-panel p-4 sm:p-5">
        {store.transactions.filter((tx) => tx.type === type).length === 0 ? (
          <EmptyState
            title={
              type === "expense"
                ? "Belum ada pengeluaran"
                : type === "income"
                  ? "Belum ada pemasukan"
                  : "Belum ada transfer"
            }
            description={
              type === "expense"
                ? "Catat pengeluaran pertama Anda agar arus kas terpantau."
                : type === "income"
                  ? "Catat pemasukan pertama Anda, misalnya gaji atau proyek freelance."
                  : "Catat perpindahan saldo antardompet, misalnya tarik tunai atau isi dompet digital."
            }
            action={
              <Button
                type="button"
                size="sm"
                className="rounded-xl"
                onClick={() => openTransactionDialog({ type })}
              >
                <Plus className="size-4" aria-hidden="true" />
                Tambah {type === "expense" ? "pengeluaran" : type === "income" ? "pemasukan" : "transfer"}
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="Tidak ada transaksi yang cocok"
            description={`Dari ${totalAll} transaksi ${type === "expense" ? "pengeluaran" : type === "income" ? "pemasukan" : "transfer"}, tidak ada yang sesuai filter saat ini.`}
            action={
              <Button type="button" variant="outline" size="sm" className="rounded-xl border-line" onClick={resetFilters}>
                Reset filter
              </Button>
            }
          />
        ) : (
          <>
            <div className="space-y-5">
              {groups.map((group) => (
                <div key={group.date}>
                  <h2 className="mb-2 text-xs font-semibold text-muted-foreground">
                    {formatDateID(group.date)}
                  </h2>
                  <ul className="divide-y divide-line">
                    {group.rows.map((tx) => {
                      const category = store.categories.find((item) => item.id === tx.category_id);
                      const isTransfer = tx.type === "transfer";
                      return (
                        <li key={tx.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-3">
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <IconBadge
                              icon={
                                <DynamicIcon
                                  name={isTransfer ? "wallet" : category?.icon ?? "circle-ellipsis"}
                                  className="size-4"
                                />
                              }
                              color={isTransfer ? "#3B82F6" : category?.color ?? "#94A3B8"}
                              className="size-9 rounded-lg"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-ink">{tx.description}</p>
                              <p className="truncate text-xs text-muted-foreground">
                                {isTransfer
                                  ? `${getWalletName(store, tx.wallet_id)} ke ${getWalletName(store, tx.to_wallet_id)}`
                                  : `${getCategoryName(store, tx.category_id)} · ${getWalletName(store, tx.wallet_id)}`}
                                {" · "}
                                {PAYMENT_METHOD_LABELS[tx.payment_method] ?? tx.payment_method}
                              </p>
                            </div>
                            <Money
                              value={tx.amount}
                              signed={tx.type !== "transfer"}
                              className={cn(
                                "text-sm font-semibold sm:hidden",
                                tx.type === "expense"
                                  ? "text-danger"
                                  : tx.type === "income"
                                    ? "text-primary"
                                    : "text-brand-blue",
                              )}
                            />
                          </div>
                          <div className="flex items-center justify-end gap-1 sm:justify-start">
                            <Money
                              value={tx.type === "expense" ? -tx.amount : tx.amount}
                              signed={tx.type !== "transfer"}
                              className={cn(
                                "mr-2 hidden text-sm font-semibold sm:inline",
                                tx.type === "expense"
                                  ? "text-danger"
                                  : tx.type === "income"
                                    ? "text-primary"
                                    : "text-brand-blue",
                              )}
                            />
                            {tx.receipt_data_url ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-9 text-muted-foreground hover:text-ink"
                                aria-label={`Lihat bukti transaksi ${tx.description}`}
                                onClick={() => setReceiptTx(tx)}
                              >
                                <Paperclip className="size-4" aria-hidden="true" />
                              </Button>
                            ) : null}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-9 text-muted-foreground hover:text-ink"
                              aria-label={`Edit transaksi ${tx.description}`}
                              onClick={() => openTransactionDialog({ editing: tx })}
                            >
                              <Pencil className="size-4" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-9 text-muted-foreground hover:text-danger"
                              aria-label={`Hapus transaksi ${tx.description}`}
                              onClick={() => setDeleteTarget(tx)}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-col items-center justify-between gap-3 border-t border-line pt-4 sm:flex-row">
              <p className="text-xs text-muted-foreground">
                Menampilkan {(safePage - 1) * PAGE_SIZE + 1} sampai{" "}
                {Math.min(safePage * PAGE_SIZE, filtered.length)} dari {filtered.length} transaksi
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-xl border-line"
                  disabled={safePage <= 1}
                  onClick={() => changePage((value) => value - 1)}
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
                  onClick={() => changePage((value) => Math.min(pageCount, value + 1))}
                >
                  Berikutnya
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-2xl border-line bg-surface p-4">
          <SheetHeader className="p-0 pb-2">
            <SheetTitle className="text-base font-semibold text-ink">Filter transaksi</SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">
              Persempit daftar berdasarkan kata kunci, dompet, kategori, atau bulan.
            </SheetDescription>
          </SheetHeader>
          {filterControls}
          <div className="flex gap-2 pt-2">
            <Button type="button" variant="outline" className="h-10 flex-1 rounded-xl border-line" onClick={resetFilters}>
              Reset
            </Button>
            <Button type="button" className="h-10 flex-1 rounded-xl" onClick={() => setFiltersOpen(false)}>
              Terapkan
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={Boolean(receiptTx)} onOpenChange={(open) => !open && setReceiptTx(null)}>
        <DialogContent className="w-[calc(100%-1.5rem)] max-w-lg rounded-2xl border border-line bg-surface p-5 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">Bukti Transaksi</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {receiptTx?.description} · {receiptTx ? formatDateID(receiptTx.occurred_at) : ""}
            </DialogDescription>
          </DialogHeader>
          {receiptTx?.receipt_data_url ? (
            receiptTx.receipt_data_url.startsWith("data:image/") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={receiptTx.receipt_data_url}
                alt={`Bukti transaksi ${receiptTx.description}`}
                className="max-h-[65vh] w-full rounded-xl border border-line object-contain"
              />
            ) : (
              <div className="space-y-3">
                <iframe
                  src={receiptTx.receipt_data_url}
                  title={`Bukti transaksi ${receiptTx.description}`}
                  className="h-[55vh] w-full rounded-xl border border-line bg-white"
                />
                <a
                  href={receiptTx.receipt_data_url}
                  download={receiptTx.receipt_name ?? "bukti-transaksi.pdf"}
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-line bg-surface-2 px-4 text-sm font-medium text-ink hover:border-primary/50"
                >
                  Unduh PDF
                </a>
              </div>
            )
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Hapus transaksi?"
        description={
          deleteTarget
            ? `Transaksi "${deleteTarget.description}" sebesar ${store.profile.hide_balances ? "Rp••••••" : `Rp${Math.round(deleteTarget.amount).toLocaleString("id-ID")}`} akan dihapus permanen. Saldo dompet dihitung ulang otomatis.`
            : ""
        }
        confirmLabel="Hapus transaksi"
        onConfirm={() => {
          if (!deleteTarget) return;
          const result = deleteTransaction(deleteTarget.id);
          if (result.ok) toast.success(result.message ?? "Transaksi dihapus.");
          else toast.error(result.error ?? "Transaksi gagal dihapus.");
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
