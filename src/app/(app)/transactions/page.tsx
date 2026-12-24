"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Filter,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  ReceiptText,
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
import { ModernSelect } from "@/components/modern-select";
import { EmptyState, PageSkeleton } from "@/components/states";
import { Money } from "@/components/money";
import { DynamicIcon } from "@/components/icons";
import { useTransactionDialog } from "@/components/app/transaction-dialog";
import { useStore } from "@/lib/store";
import { D, getCategoryName, getWalletName, roundMoney } from "@/lib/finance";
import { datePart, formatDateID, formatRupiah, formatTimeID, monthLabelFromKey } from "@/lib/format";
import { PAYMENT_METHOD_LABELS } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import type { Transaction, TransactionType } from "@/lib/types";

const PAGE_SIZE = 10;

function TransactionsContent() {
  const { store, ready, deleteTransaction } = useStore();
  const { openTransactionDialog } = useTransactionDialog();
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryType = searchParams.get("type");
  const querySearch = searchParams.get("search");
  const queryCategory = searchParams.get("category");
  const queryWallet = searchParams.get("wallet");
  const initialType: TransactionType =
    queryType === "income" || queryType === "expense" || queryType === "transfer" ? queryType : "expense";

  const [type, setType] = useState<TransactionType>(initialType);
  const [search, setSearch] = useState(querySearch ?? "");
  const [walletFilter, setWalletFilter] = useState(queryWallet ?? "all");
  const [categoryFilter, setCategoryFilter] = useState(queryCategory ?? "all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [pageState, setPageState] = useState<{ key: string; page: number }>({ key: "", page: 1 });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null);
  const [receiptDocIds, setReceiptDocIds] = useState<string[] | null>(null);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [selectingReceipt, setSelectingReceipt] = useState(false);
  const [selectedReceiptIds, setSelectedReceiptIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);

  useEffect(() => {
    // Sinkronkan filter ketika navigasi client-side mengubah query string.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (queryType === "income" || queryType === "expense" || queryType === "transfer") setType(queryType);
    if (querySearch) setSearch(querySearch);
    if (queryCategory) setCategoryFilter(queryCategory);
    if (queryWallet) setWalletFilter(queryWallet);
  }, [queryType, querySearch, queryCategory, queryWallet]);

  const changeType = (next: TransactionType) => {
    setType(next);
    setCategoryFilter("all");
    if (next !== "expense") {
      setSelectingReceipt(false);
      setSelectedReceiptIds([]);
    }
    const params = new URLSearchParams(searchParams.toString());
    params.set("type", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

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

  const receiptDocTxs = receiptDocIds
    ? store.transactions
        .filter((tx) => receiptDocIds.includes(tx.id))
        .sort((a, b) => a.occurred_at.localeCompare(b.occurred_at) || a.id.localeCompare(b.id))
    : [];
  const receiptDocTotal = roundMoney(receiptDocTxs.reduce((sum, tx) => sum.plus(D(tx.amount)), D(0)));

  const resetFilters = () => {
    setSearch("");
    setWalletFilter("all");
    setCategoryFilter("all");
    setMonthFilter("all");
  };

  const downloadReceipt = async (ids: string[]) => {
    if (receiptBusy || ids.length === 0) return;
    setReceiptBusy(true);
    try {
      const receiptStore = {
        ...store,
        transactions: store.transactions.map((tx) => ({
          ...tx,
          receipt_data_url: null,
          receipt_name: null,
        })),
      };
      const response = await fetch("/api/receipts/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store: receiptStore, transactionIds: ids }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        toast.error(payload?.error ?? t("Struk gagal dibuat."));
        return;
      }
      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const match = /filename="([^"]+)"/.exec(disposition);
      const firstTx = store.transactions.find((tx) => tx.id === ids[0]);
      const filename =
        match?.[1] ?? `PantauDuit_Struk_${firstTx ? datePart(firstTx.occurred_at) : datePart(new Date().toISOString())}.pdf`;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success(t("Struk berhasil diunduh."));
      setReceiptDocIds(null);
      setSelectedReceiptIds([]);
      setSelectingReceipt(false);
    } catch {
      toast.error(t("Tidak dapat terhubung ke server. Coba lagi."));
    } finally {
      setReceiptBusy(false);
    }
  };

  const toggleReceiptSelection = (id: string) => {
    setSelectedReceiptIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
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
            placeholder={t("Deskripsi, kategori, dompet")}
            className="h-10 rounded-xl border-line bg-surface-2 pl-9 pr-3 text-sm text-ink"
          />
        </div>
      </Field>
      <Field label="Dompet" htmlFor="tx-filter-wallet">
        <ModernSelect
          id="tx-filter-wallet"
          className="h-10"
          value={walletFilter}
          ariaLabel={t("Dompet")}
          onChange={setWalletFilter}
          options={[
            { value: "all", label: t("Semua dompet") },
            ...walletOptions.map((wallet) => ({
              value: wallet.id,
              label: `${wallet.name}${wallet.is_archived ? ` (${t("arsip")})` : ""}`,
            })),
          ]}
        />
      </Field>
      {type !== "transfer" ? (
        <Field label="Kategori" htmlFor="tx-filter-category">
          <ModernSelect
            id="tx-filter-category"
            className="h-10"
            value={categoryFilter}
            ariaLabel={t("Kategori")}
            onChange={setCategoryFilter}
            options={[
              { value: "all", label: t("Semua kategori") },
              ...categories.map((category) => ({ value: category.id, label: category.name })),
            ]}
          />
        </Field>
      ) : null}
      <Field label="Bulan" htmlFor="tx-filter-month">
        <ModernSelect
          id="tx-filter-month"
          className="h-10"
          value={monthFilter}
          ariaLabel={t("Bulan")}
          onChange={setMonthFilter}
          options={[
            { value: "all", label: t("Semua bulan") },
            ...monthOptions.map((key) => ({ value: key, label: monthLabelFromKey(key) })),
          ]}
        />
      </Field>
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Transaksi"
        description="Catat pemasukan, pengeluaran, dan transfer."
        actions={
          <Button
            type="button"
            size="sm"
            className="h-10 rounded-xl px-3.5"
            onClick={() => openTransactionDialog({ type })}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t("Tambah transaksi")}
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedControl
          ariaLabel="Jenis transaksi"
          value={type}
          onChange={(next) => changeType(next)}
          options={[
            { value: "expense", label: "Pengeluaran" },
            { value: "income", label: "Pemasukan" },
            { value: "transfer", label: "Transfer" },
          ]}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
          {type === "expense" && filtered.length > 0 ? (
            <Button
              type="button"
              variant={selectingReceipt ? "default" : "outline"}
              size="sm"
              className={cn("h-10 rounded-xl", !selectingReceipt && "border-line")}
              onClick={() => {
                setSelectingReceipt((current) => !current);
                setSelectedReceiptIds([]);
              }}
            >
              <ReceiptText className="size-4" aria-hidden="true" />
              {t(selectingReceipt ? "Selesai pilih" : "Pilih untuk struk")}
            </Button>
          ) : null}
          <p className="order-last w-full text-xs text-muted-foreground sm:order-none sm:w-auto">
            {filtered.length} {t("transaksi")}
            {filtered.length > 0 ? (
              <>
                {" "}
                · {t("Total")}{" "}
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
            {t("Filter")}
          </Button>
        </div>
      </div>

      <div className="card-panel hidden p-4 md:block">{filterControls}</div>

      {selectingReceipt && type === "expense" ? (
        <section
          aria-label="Pilihan transaksi untuk struk"
          className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-xs text-muted-foreground">
            <span className="font-semibold text-ink">{selectedReceiptIds.length} {t("dipilih")}</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-xl border-line"
              onClick={() =>
                setSelectedReceiptIds(
                  filtered.length > 0 && selectedReceiptIds.length === filtered.length
                    ? []
                    : filtered.map((tx) => tx.id),
                )
              }
            >
              {t(filtered.length > 0 && selectedReceiptIds.length === filtered.length ? "Batalkan semua" : "Pilih semua")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-xl border-line"
              onClick={() => {
                setSelectedReceiptIds([]);
                setSelectingReceipt(false);
              }}
            >
              {t("Batal")}
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-9 rounded-xl"
              disabled={selectedReceiptIds.length === 0}
              onClick={() => setReceiptDocIds(selectedReceiptIds)}
            >
              <ReceiptText className="size-4" aria-hidden="true" />
              {t("Buat struk")} ({selectedReceiptIds.length})
            </Button>
          </div>
        </section>
      ) : null}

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
            action={
              <Button
                type="button"
                size="sm"
                className="rounded-xl"
                onClick={() => openTransactionDialog({ type })}
              >
                <Plus className="size-4" aria-hidden="true" />
                {t("Tambah")} {t(type === "expense" ? "pengeluaran" : type === "income" ? "pemasukan" : "transfer")}
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="Tidak ada hasil"
            action={
              <Button type="button" variant="outline" size="sm" className="rounded-xl border-line" onClick={resetFilters}>
                {t("Reset filter")}
              </Button>
            }
          />
        ) : (
          <>
            <div className="space-y-5">
              {groups.map((group) => (
                <div key={group.date}>
                  <h2 className="mb-2 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                    <span>{formatDateID(group.date)}</span>
                    <span className="h-px flex-1 bg-line" aria-hidden="true" />
                  </h2>
                  <ul className="divide-y divide-line">
                    {group.rows.map((tx) => {
                      const category = store.categories.find((item) => item.id === tx.category_id);
                      const isTransfer = tx.type === "transfer";
                      const title = tx.description.trim() || (isTransfer ? t("Transfer") : getCategoryName(store, tx.category_id));
                      return (
                        <li key={tx.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-3">
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            {selectingReceipt && tx.type === "expense" ? (
                              <input
                                type="checkbox"
                                checked={selectedReceiptIds.includes(tx.id)}
                                onChange={() => toggleReceiptSelection(tx.id)}
                                aria-label={`Pilih transaksi ${tx.description} untuk struk`}
                                className="size-4 shrink-0 accent-[var(--primary)]"
                              />
                            ) : null}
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
                              <p className="truncate text-sm font-medium text-ink">{title}</p>
                              <p className="truncate text-xs text-muted-foreground">
                                {formatTimeID(tx.occurred_at)} ·{" "}
                                {isTransfer
                                  ? `${getWalletName(store, tx.wallet_id)} ${t("ke")} ${getWalletName(store, tx.to_wallet_id)}`
                                  : `${getCategoryName(store, tx.category_id)} · ${getWalletName(store, tx.wallet_id)}`}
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
                                className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                                aria-label={`Lihat bukti transaksi ${tx.description}`}
                                onClick={() => setReceiptTx(tx)}
                              >
                                <Paperclip className="size-4" aria-hidden="true" />
                              </Button>
                            ) : null}
                            {tx.type === "expense" ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                                aria-label={`Buat struk pengeluaran ${tx.description}`}
                                onClick={() => setReceiptDocIds([tx.id])}
                              >
                                <ReceiptText className="size-4" aria-hidden="true" />
                              </Button>
                            ) : null}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                              aria-label={`Ubah transaksi ${tx.description}`}
                              onClick={() => openTransactionDialog({ editing: tx })}
                            >
                              <Pencil className="size-4" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-11 text-muted-foreground hover:text-danger sm:size-9"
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
              <p className="tabular text-xs text-muted-foreground">
                {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} / {filtered.length}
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
                  {t("Sebelumnya")}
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
                  {t("Berikutnya")}
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl border-line bg-surface px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <SheetHeader className="p-0 pb-2 pr-12">
            <SheetTitle className="text-base font-semibold text-ink">{t("Filter transaksi")}</SheetTitle>
            <SheetDescription className="sr-only">{t("Filter transaksi")}</SheetDescription>
          </SheetHeader>
          {filterControls}
          <div className="flex gap-2 pt-2">
            <Button type="button" variant="outline" className="h-10 flex-1 rounded-xl border-line" onClick={resetFilters}>
              {t("Reset")}
            </Button>
            <Button type="button" className="h-10 flex-1 rounded-xl" onClick={() => setFiltersOpen(false)}>
              {t("Terapkan")}
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={Boolean(receiptTx)} onOpenChange={(open) => !open && setReceiptTx(null)}>
        <DialogContent className="w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] max-w-lg rounded-2xl border border-line bg-surface p-4 sm:p-5 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">{t("Bukti transaksi")}</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {receiptTx?.description} · {receiptTx ? formatDateID(receiptTx.occurred_at) : ""}
            </DialogDescription>
          </DialogHeader>
          {receiptTx?.receipt_data_url ? (
            receiptTx.receipt_data_url.startsWith("data:image/") ||
            (receiptTx.receipt_data_url.startsWith("http") &&
              /\.(jpe?g|png|webp)(\?|$)/i.test(receiptTx.receipt_data_url)) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={receiptTx.receipt_data_url}
                alt={`${t("Bukti transaksi")} ${receiptTx.description}`}
                className="max-h-[65dvh] w-full rounded-xl border border-line object-contain"
              />
            ) : (
              <div className="space-y-3">
                <iframe
                  src={receiptTx.receipt_data_url}
                  title={`${t("Bukti transaksi")} ${receiptTx.description}`}
                  className="h-[55dvh] w-full rounded-xl border border-line bg-white"
                />
                <a
                  href={receiptTx.receipt_data_url}
                  download={receiptTx.receipt_name ?? "bukti-transaksi.pdf"}
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-line bg-surface-2 px-4 text-sm font-medium text-ink hover:border-primary/50"
                >
                  {t("Unduh PDF")}
                </a>
              </div>
            )
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(receiptDocIds)} onOpenChange={(open) => !open && !receiptBusy && setReceiptDocIds(null)}>
        <DialogContent className="w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] max-w-md rounded-2xl border border-line bg-surface p-4 sm:p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">
              {t(receiptDocTxs.length > 1 ? "Buat struk beberapa transaksi" : "Buat struk pengeluaran")}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {receiptDocTxs.length > 1 ? `${receiptDocTxs.length} transaksi · PDF` : "PDF"}
            </DialogDescription>
          </DialogHeader>
          {receiptDocTxs.length > 0 ? (
            <div className="space-y-4">
              {receiptDocTxs.length === 1 ? (
                <dl className="space-y-2 rounded-xl border border-line bg-surface-2/50 p-4 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-muted-foreground">{t("Deskripsi")}</dt>
                    <dd className="text-right font-medium text-ink">{receiptDocTxs[0].description}</dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-muted-foreground">Tanggal</dt>
                    <dd className="text-right font-medium text-ink">{formatDateID(receiptDocTxs[0].occurred_at)}</dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-muted-foreground">Kategori</dt>
                    <dd className="text-right font-medium text-ink">
                      {getCategoryName(store, receiptDocTxs[0].category_id)}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-muted-foreground">Dompet</dt>
                    <dd className="text-right font-medium text-ink">{getWalletName(store, receiptDocTxs[0].wallet_id)}</dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-muted-foreground">{t("Metode bayar")}</dt>
                    <dd className="text-right font-medium text-ink">
                      {PAYMENT_METHOD_LABELS[receiptDocTxs[0].payment_method] ?? receiptDocTxs[0].payment_method}
                    </dd>
                  </div>
                </dl>
              ) : (
                <ul className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-line bg-surface-2/50 p-3 text-xs">
                  {receiptDocTxs.map((tx) => (
                    <li key={tx.id} className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink">{tx.description}</span>
                        <span className="block text-muted-foreground">
                          {formatDateID(tx.occurred_at)} · {getCategoryName(store, tx.category_id)}
                        </span>
                      </span>
                      <Money value={tx.amount} className="shrink-0 font-medium text-ink" />
                    </li>
                  ))}
                </ul>
              )}
              <dl className="space-y-2 rounded-xl border border-line bg-surface-2/50 p-4 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {receiptDocTxs.length > 1 ? `${t("Total")} (${receiptDocTxs.length} ${t("transaksi")})` : t("Total")}
                  </dt>
                  <dd className="text-right">
                    <Money value={receiptDocTotal} className="text-base font-semibold text-ink" />
                  </dd>
                </div>
              </dl>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 rounded-xl border-line"
                  disabled={receiptBusy}
                  onClick={() => setReceiptDocIds(null)}
                >
                  {t("Batal")}
                </Button>
                <Button
                  type="button"
                  className="h-10 rounded-xl px-4"
                  disabled={receiptBusy}
                  onClick={() => void downloadReceipt(receiptDocTxs.map((tx) => tx.id))}
                >
                  {receiptBusy ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ReceiptText className="size-4" aria-hidden="true" />
                  )}
                  {t(receiptBusy ? "Membuat struk..." : "Unduh PDF")}
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t("Hapus transaksi?")}
        description={
          deleteTarget
            ? `"${deleteTarget.description || getCategoryName(store, deleteTarget.category_id)}" (${store.profile.hide_balances ? "Rp••••••" : formatRupiah(deleteTarget.amount)}) akan dihapus permanen.`
            : ""
        }
        confirmLabel={t("Hapus")}
        onConfirm={() => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          setDeleteTarget(null);
          void (async () => {
            const result = await deleteTransaction(id);
            if (result.ok) toast.success(result.message ?? t("Transaksi dihapus."));
            else toast.error(result.error ?? t("Transaksi gagal dihapus."));
          })();
        }}
      />
    </div>
  );
}

export default function TransactionsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TransactionsContent />
    </Suspense>
  );
}
