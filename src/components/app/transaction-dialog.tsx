"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ConfirmDialog, Field, SegmentedControl } from "@/components/controls";
import { InlineError } from "@/components/states";
import { useStore } from "@/lib/store";
import type { PaymentMethod, Transaction, TransactionType } from "@/lib/types";
import { formatMoneyInput, formatRupiah, isFutureDate, parseAmount, todayISO } from "@/lib/format";
import type { TransactionFormInput } from "@/lib/validation";
import { useI18n } from "@/lib/i18n";

const DEFAULT_PAYMENT_METHOD: PaymentMethod = "bank_transfer";

interface OpenOptions {
  type?: TransactionType;
  editing?: Transaction | null;
  presetWalletId?: string;
}

interface TransactionDialogContextValue {
  openTransactionDialog: (options?: OpenOptions) => void;
}

const TransactionDialogContext = createContext<TransactionDialogContextValue | null>(null);

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function TransactionDialog({
  open,
  onOpenChange,
  initialOptions,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialOptions?: OpenOptions;
}) {
  const { t } = useI18n();
  const { store, saveTransaction } = useStore();
  const editing = initialOptions?.editing ?? null;
  const [type, setType] = useState<TransactionType>("expense");
  const [amountText, setAmountText] = useState("");
  const [date, setDate] = useState(todayISO());
  const [walletId, setWalletId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [toWalletId, setToWalletId] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmNegative, setConfirmNegative] = useState<{ input: TransactionFormInput; error: string } | null>(null);
  const idempotencyKeyRef = useRef<string>("");

  const categories = store.categories.filter(
    (category) =>
      category.type === type &&
      (!category.is_archived || (editing && editing.category_id === category.id)),
  );
  const selectableWallets = store.wallets.filter(
    (wallet) => !wallet.is_archived || (editing && editing.wallet_id === wallet.id),
  );
  const targetWallets = selectableWallets.filter((wallet) => wallet.id !== walletId);
  const selectedWallet = store.wallets.find((wallet) => wallet.id === walletId);

  const resetForm = useCallback(
    (options?: OpenOptions) => {
      const tx = options?.editing ?? null;
      void editing;
      const active = store.wallets.filter((wallet) => !wallet.is_archived);
      const nextType = tx?.type ?? options?.type ?? "expense";
      const wallet =
        active.find((item) => item.id === options?.presetWalletId) ??
        active.find((item) => item.id === tx?.wallet_id) ??
        active.find((item) => item.is_default) ??
        active[0];
      const cats = store.categories.filter((category) => category.type === nextType && !category.is_archived);
      const otherWallet = active.find((item) => item.id !== wallet?.id);
      setType(nextType);
      setAmountText(tx ? formatMoneyInput(String(tx.amount)) : "");
      setDate(tx ? tx.occurred_at.slice(0, 10) : todayISO());
      setWalletId(wallet?.id ?? "");
      setCategoryId(tx?.category_id ?? (nextType === "transfer" ? "" : cats[0]?.id ?? ""));
      setToWalletId(tx?.to_wallet_id ?? (nextType === "transfer" ? otherWallet?.id ?? "" : ""));
      setDescription(tx?.description ?? "");
      setErrors({});
      setFormError(null);
      setSaving(false);
      setConfirmNegative(null);
      idempotencyKeyRef.current = newIdempotencyKey();
    },
    [store.wallets, store.categories, editing],
  );

  useEffect(() => {
    // Form diinisialisasi sekali saat dialog dibuka; komponen di-remount lewat key.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    resetForm(initialOptions);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    setErrors({});
    setFormError(null);
    if (nextType === "transfer") {
      setCategoryId("");
      if (!toWalletId || toWalletId === walletId) {
        const other = store.wallets.find((wallet) => !wallet.is_archived && wallet.id !== walletId);
        setToWalletId(other?.id ?? "");
      }
    } else {
      const firstCategory = store.categories.find((category) => category.type === nextType && !category.is_archived);
      setCategoryId(firstCategory?.id ?? "");
      setToWalletId("");
    }
  };

  const buildInput = (): { input?: TransactionFormInput; fieldErrors: Record<string, string> } => {
    const fieldErrors: Record<string, string> = {};
    const amount = parseAmount(amountText);
    if (amount === null) fieldErrors.amount = "Nominal tidak valid. Contoh: 25000, 25rb, 1,5jt.";
    if (!date) fieldErrors.date = "Tanggal wajib diisi.";
    else if (isFutureDate(date)) fieldErrors.date = "Tanggal tidak boleh di masa depan.";
    if (!walletId) fieldErrors.wallet = "Pilih dompet.";
    if (type !== "transfer" && !categoryId) fieldErrors.category = "Pilih kategori.";
    if (type === "transfer" && !toWalletId) fieldErrors.toWallet = "Pilih dompet tujuan.";
    if (type === "transfer" && toWalletId === walletId) {
      fieldErrors.toWallet = "Dompet tujuan tidak boleh sama dengan dompet asal.";
    }
    if (Object.keys(fieldErrors).length > 0 || amount === null) return { fieldErrors };
    return {
      fieldErrors,
      input: {
        type,
        amount,
        date,
        wallet_id: walletId,
        category_id: type === "transfer" ? null : categoryId,
        to_wallet_id: type === "transfer" ? toWalletId : null,
        description: description.trim(),
        payment_method: editing?.payment_method ?? DEFAULT_PAYMENT_METHOD,
        receipt_data_url: editing?.receipt_data_url ?? null,
        receipt_name: editing?.receipt_name ?? null,
      },
    };
  };

  const submit = async (allowNegative = false) => {
    if (saving) return;
    setFormError(null);
    const { input, fieldErrors } = buildInput();
    setErrors(fieldErrors);
    if (!input) return;
    setSaving(true);
    const result = await saveTransaction(input, {
      id: editing?.id,
      idempotencyKey: editing ? undefined : idempotencyKeyRef.current,
      allowNegative,
    });
    setSaving(false);
    if (!result.ok) {
      if (result.code === "insufficient_balance") {
        setConfirmNegative({ input, error: result.error ?? "Saldo dompet tidak cukup." });
        return;
      }
      setFormError(result.error ?? "Transaksi gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Transaksi disimpan.");
    onOpenChange(false);
  };

  const confirmSaveNegative = async () => {
    if (!confirmNegative) return;
    const result = await saveTransaction(confirmNegative.input, {
      id: editing?.id,
      idempotencyKey: editing ? undefined : idempotencyKeyRef.current,
      allowNegative: true,
    });
    if (!result.ok) {
      toast.error(result.error ?? "Transaksi gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Transaksi disimpan.");
    setConfirmNegative(null);
    onOpenChange(false);
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!saving) onOpenChange(next);
        }}
      >
        <DialogContent className="max-h-[92vh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface p-5 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-ink">
              {editing ? "Ubah transaksi" : "Tambah transaksi"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Transfer tidak dihitung sebagai pemasukan atau pengeluaran.
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void submit(false);
            }}
          >
            <SegmentedControl
              ariaLabel="Jenis transaksi"
              className="w-full sm:w-full"
              value={type}
              onChange={handleTypeChange}
              options={[
                { value: "expense", label: "Pengeluaran" },
                { value: "income", label: "Pemasukan" },
                { value: "transfer", label: "Transfer" },
              ]}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("Nominal (Rp)")} htmlFor="tx-amount" error={errors.amount} hint={t("25.000, 25rb, 1,5jt")}>
                <Input
                  id="tx-amount"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0"
                  value={amountText}
                  onChange={(event) => setAmountText(formatMoneyInput(event.target.value))}
                  aria-invalid={Boolean(errors.amount)}
                  className="h-11 rounded-xl border-line bg-surface-2 px-3 text-base text-ink"
                />
              </Field>
              <Field label={t("Tanggal")} htmlFor="tx-date" error={errors.date}>
                <Input
                  id="tx-date"
                  type="date"
                  max={todayISO()}
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  aria-invalid={Boolean(errors.date)}
                  className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={type === "transfer" ? "Dari dompet" : "Dompet"} htmlFor="tx-wallet" error={errors.wallet}>
                <select
                  id="tx-wallet"
                  className="field-base h-11"
                  value={walletId}
                  onChange={(event) => {
                    setWalletId(event.target.value);
                    if (type === "transfer" && toWalletId === event.target.value) {
                      const other = selectableWallets.find((wallet) => wallet.id !== event.target.value);
                      setToWalletId(other?.id ?? "");
                    }
                  }}
                  aria-invalid={Boolean(errors.wallet)}
                >
                  <option value="">{t("Pilih dompet")}</option>
                  {selectableWallets.map((wallet) => (
                    <option key={wallet.id} value={wallet.id}>
                      {wallet.name}
                      {wallet.is_archived ? " (arsip)" : ""}
                    </option>
                  ))}
                </select>
              </Field>

              {type === "transfer" ? (
                <Field label={t("Ke dompet")} htmlFor="tx-to-wallet" error={errors.toWallet}>
                  <select
                    id="tx-to-wallet"
                    className="field-base h-11"
                    value={toWalletId}
                    onChange={(event) => setToWalletId(event.target.value)}
                    aria-invalid={Boolean(errors.toWallet)}
                  >
                    <option value="">{t("Pilih dompet tujuan")}</option>
                    {targetWallets.map((wallet) => (
                      <option key={wallet.id} value={wallet.id}>
                        {wallet.name}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : (
                <Field label={t("Kategori")} htmlFor="tx-category" error={errors.category}>
                  <select
                    id="tx-category"
                    className="field-base h-11"
                    value={categoryId}
                    onChange={(event) => setCategoryId(event.target.value)}
                    aria-invalid={Boolean(errors.category)}
                  >
                    <option value="">{t("Pilih kategori")}</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                        {category.is_archived ? " (arsip)" : ""}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </div>

            <Field label={t("Deskripsi (opsional)")} htmlFor="tx-description" error={errors.description}>
              <Input
                id="tx-description"
                maxLength={160}
                placeholder={type === "transfer" ? "Contoh: Isi saldo DANA" : "Contoh: Makan siang kantor"}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                aria-invalid={Boolean(errors.description)}
                className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>

            {selectedWallet && type !== "income" ? (
              <p className="text-xs text-muted-foreground">
                Saldo {selectedWallet.name} saat ini{" "}
                <span className="tabular font-medium text-ink">
                  {store.profile.hide_balances
                    ? "Rp••••••"
                    : formatRupiah(selectedWallet.current_balance)}
                </span>
                .
              </p>
            ) : null}

            {formError ? <InlineError message={formError} /> : null}

            <div className="grid grid-cols-2 gap-2 border-t border-line pt-4 sm:flex sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full rounded-xl border-line sm:w-auto"
                disabled={saving}
                onClick={() => onOpenChange(false)}
              >
                Batal
              </Button>
              <Button type="submit" className="h-10 w-full rounded-xl px-4 sm:w-auto" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Menyimpan...
                  </>
                ) : editing ? (
                  "Simpan Perubahan"
                ) : (
                  "Simpan Transaksi"
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirmNegative)}
        onOpenChange={(next) => {
          if (!next) setConfirmNegative(null);
        }}
        title={t("Saldo dompet tidak cukup")}
        description={`${confirmNegative?.error ?? "Saldo tidak cukup."} Tetap simpan transaksi? Saldo dompet akan menjadi negatif dan ditandai merah.`}
        confirmLabel={t("Tetap simpan")}
        cancelLabel="Batal"
        destructive={false}
        onConfirm={() => void confirmSaveNegative()}
      />
    </>
  );
}

export function TransactionDialogProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [pendingOptions, setPendingOptions] = useState<OpenOptions | undefined>(undefined);
  const [seed, setSeed] = useState(0);

  const openTransactionDialog = useCallback((options?: OpenOptions) => {
    setEditing(options?.editing ?? null);
    setPendingOptions(options);
    setSeed((value) => value + 1);
    setOpen(true);
  }, []);

  const value = useMemo(() => ({ openTransactionDialog }), [openTransactionDialog]);

  return (
    <TransactionDialogContext.Provider value={value}>
      {children}
      {open ? (
        <TransactionDialog
          key={`${seed}-${editing?.id ?? "new"}`}
          open={open}
          onOpenChange={setOpen}
          initialOptions={pendingOptions}
        />
      ) : null}
    </TransactionDialogContext.Provider>
  );
}

export function useTransactionDialog(): TransactionDialogContextValue {
  const context = useContext(TransactionDialogContext);
  if (!context) throw new Error("useTransactionDialog harus dipakai di dalam TransactionDialogProvider");
  return context;
}
