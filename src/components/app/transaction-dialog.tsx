"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import { FileText, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ConfirmDialog, Field, SegmentedControl } from "@/components/controls";
import { InlineError } from "@/components/states";
import { useStore } from "@/lib/store";
import type { PaymentMethod, Transaction, TransactionType } from "@/lib/types";
import { isFutureDate, parseAmount, todayISO } from "@/lib/format";
import {
  MAX_RECEIPT_BYTES,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  RECEIPT_MIME_TYPES,
  validateReceiptDataUrl,
  type TransactionFormInput,
} from "@/lib/validation";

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

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Gagal membaca file"));
    reader.readAsDataURL(file);
  });
}

async function compressImage(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Gagal memuat gambar"));
      element.src = objectUrl;
    });
    const maxSide = 1280;
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth || maxSide, image.naturalHeight || maxSide));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round((image.naturalWidth || maxSide) * scale));
    canvas.height = Math.max(1, Math.round((image.naturalHeight || maxSide) * scale));
    const context = canvas.getContext("2d");
    if (!context) return await readAsDataUrl(file);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.78);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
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
  const { store, saveTransaction } = useStore();
  const editing = initialOptions?.editing ?? null;
  const [type, setType] = useState<TransactionType>("expense");
  const [amountText, setAmountText] = useState("");
  const [date, setDate] = useState(todayISO());
  const [walletId, setWalletId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [toWalletId, setToWalletId] = useState("");
  const [description, setDescription] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("bank_transfer");
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | null>(null);
  const [receiptName, setReceiptName] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmNegative, setConfirmNegative] = useState<{ input: TransactionFormInput; error: string } | null>(null);
  const idempotencyKeyRef = useRef<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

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
      setAmountText(tx ? String(tx.amount) : "");
      setDate(tx ? tx.occurred_at.slice(0, 10) : todayISO());
      setWalletId(wallet?.id ?? "");
      setCategoryId(tx?.category_id ?? (nextType === "transfer" ? "" : cats[0]?.id ?? ""));
      setToWalletId(tx?.to_wallet_id ?? (nextType === "transfer" ? otherWallet?.id ?? "" : ""));
      setDescription(tx?.description ?? "");
      setPaymentMethod(tx?.payment_method ?? "bank_transfer");
      setReceiptDataUrl(tx?.receipt_data_url ?? null);
      setReceiptName(tx?.receipt_name ?? null);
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

  const handleReceiptChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!(RECEIPT_MIME_TYPES as readonly string[]).includes(file.type)) {
      setErrors((prev) => ({ ...prev, receipt: "Tipe lampiran harus JPG, PNG, WebP, atau PDF." }));
      return;
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      setErrors((prev) => ({ ...prev, receipt: "Ukuran lampiran maksimal 5 MB." }));
      return;
    }
    if (file.type === "application/pdf" && file.size > 2.5 * 1024 * 1024) {
      setErrors((prev) => ({
        ...prev,
        receipt: "PDF di atas 2,5 MB tidak muat di penyimpanan lokal browser. Perkecil file dulu.",
      }));
      return;
    }
    try {
      const dataUrl = file.type.startsWith("image/") ? await compressImage(file) : await readAsDataUrl(file);
      const receiptError = validateReceiptDataUrl(dataUrl);
      if (receiptError) {
        setErrors((prev) => ({ ...prev, receipt: receiptError }));
        return;
      }
      setReceiptDataUrl(dataUrl);
      setReceiptName(file.name);
      setErrors((prev) => ({ ...prev, receipt: "" }));
    } catch {
      setErrors((prev) => ({ ...prev, receipt: "Lampiran gagal dibaca. Coba file lain." }));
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
    if (!description.trim()) fieldErrors.description = "Deskripsi wajib diisi.";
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
        payment_method: paymentMethod,
        receipt_data_url: receiptDataUrl,
        receipt_name: receiptName,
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
    await new Promise((resolve) => setTimeout(resolve, 120));
    const result = saveTransaction(input, {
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

  const confirmSaveNegative = () => {
    if (!confirmNegative) return;
    const result = saveTransaction(confirmNegative.input, {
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

  const previewIsImage = receiptDataUrl?.startsWith("data:image/");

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
              {editing ? "Edit Transaksi" : "Tambah Transaksi"}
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
              <Field label="Nominal (Rp)" htmlFor="tx-amount" error={errors.amount} hint="Contoh: 25000, 25rb, 1,5jt">
                <Input
                  id="tx-amount"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="25rb"
                  value={amountText}
                  onChange={(event) => setAmountText(event.target.value)}
                  aria-invalid={Boolean(errors.amount)}
                  className="h-11 rounded-xl border-line bg-surface-2 px-3 text-base text-ink"
                />
              </Field>
              <Field label="Tanggal" htmlFor="tx-date" error={errors.date}>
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
                  <option value="">Pilih dompet</option>
                  {selectableWallets.map((wallet) => (
                    <option key={wallet.id} value={wallet.id}>
                      {wallet.name}
                      {wallet.is_archived ? " (arsip)" : ""}
                    </option>
                  ))}
                </select>
              </Field>

              {type === "transfer" ? (
                <Field label="Ke dompet" htmlFor="tx-to-wallet" error={errors.toWallet}>
                  <select
                    id="tx-to-wallet"
                    className="field-base h-11"
                    value={toWalletId}
                    onChange={(event) => setToWalletId(event.target.value)}
                    aria-invalid={Boolean(errors.toWallet)}
                  >
                    <option value="">Pilih dompet tujuan</option>
                    {targetWallets.map((wallet) => (
                      <option key={wallet.id} value={wallet.id}>
                        {wallet.name}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : (
                <Field label="Kategori" htmlFor="tx-category" error={errors.category}>
                  <select
                    id="tx-category"
                    className="field-base h-11"
                    value={categoryId}
                    onChange={(event) => setCategoryId(event.target.value)}
                    aria-invalid={Boolean(errors.category)}
                  >
                    <option value="">Pilih kategori</option>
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

            <Field label="Deskripsi" htmlFor="tx-description" error={errors.description}>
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

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Metode pembayaran" htmlFor="tx-method">
                <select
                  id="tx-method"
                  className="field-base h-11"
                  value={paymentMethod}
                  onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}
                >
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {PAYMENT_METHOD_LABELS[method]}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Bukti transaksi (opsional)" htmlFor="tx-receipt" error={errors.receipt} hint="JPG, PNG, WebP, atau PDF. Maks 5 MB.">
                <input
                  ref={fileInputRef}
                  id="tx-receipt"
                  type="file"
                  accept={RECEIPT_MIME_TYPES.join(",")}
                  className="sr-only"
                  onChange={(event) => void handleReceiptChange(event)}
                />
                {receiptDataUrl ? (
                  <div className="flex items-center gap-2 rounded-xl border border-line bg-surface-2 p-2">
                    {previewIsImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={receiptDataUrl}
                        alt="Pratinjau lampiran"
                        className="size-12 rounded-lg border border-line object-cover"
                      />
                    ) : (
                      <span className="flex size-12 items-center justify-center rounded-lg bg-surface text-brand-blue">
                        <FileText className="size-5" aria-hidden="true" />
                      </span>
                    )}
                    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                      {receiptName ?? "Lampiran"}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Hapus lampiran"
                      onClick={() => {
                        setReceiptDataUrl(null);
                        setReceiptName(null);
                      }}
                    >
                      <X className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 w-full justify-start rounded-xl border-line bg-surface-2 text-sm text-muted-foreground hover:text-ink"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Paperclip className="size-4" aria-hidden="true" />
                    Pilih lampiran
                  </Button>
                )}
              </Field>
            </div>

            {selectedWallet && type !== "income" ? (
              <p className="text-xs text-muted-foreground">
                Saldo {selectedWallet.name} saat ini{" "}
                <span className="tabular font-medium text-ink">
                  {store.profile.hide_balances
                    ? "Rp••••••"
                    : `Rp${Math.round(selectedWallet.current_balance).toLocaleString("id-ID")}`}
                </span>
                .
              </p>
            ) : null}

            {formError ? <InlineError message={formError} /> : null}

            <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-xl border-line"
                disabled={saving}
                onClick={() => onOpenChange(false)}
              >
                Batal
              </Button>
              <Button type="submit" className="h-10 rounded-xl px-4" disabled={saving}>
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
        title="Saldo dompet tidak cukup"
        description={`${confirmNegative?.error ?? "Saldo tidak cukup."} Tetap simpan transaksi? Saldo dompet akan menjadi negatif dan ditandai merah.`}
        confirmLabel="Tetap simpan"
        cancelLabel="Batal"
        destructive={false}
        onConfirm={confirmSaveNegative}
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
