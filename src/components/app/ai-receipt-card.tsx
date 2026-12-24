"use client";

import { useState } from "react";
import { Check, ImageIcon, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, SegmentedControl } from "@/components/controls";
import { ModernSelect } from "@/components/modern-select";
import { useStore } from "@/lib/store";
import type { ReceiptDraft } from "@/lib/ai/receipt";
import type { TransactionFormInput } from "@/lib/validation";
import { formatMoneyInput, formatRupiah, parseAmount, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";

const CONFIDENCE_LABELS: Record<string, string> = {
  high: "yakin",
  medium: "cukup yakin",
  low: "kurang yakin",
};

function parseBalanceInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (/^0([.,]0+)?$/.test(trimmed)) return 0;
  return parseAmount(trimmed);
}

export function AiReceiptCard({
  draft,
  receipt,
  saving,
  onSaveTransaction,
  onSaveBalance,
  onCancel,
}: {
  draft: ReceiptDraft;
  receipt: { dataUrl: string; name: string } | null;
  saving: boolean;
  onSaveTransaction: (input: TransactionFormInput) => void;
  onSaveBalance: (walletId: string, targetBalance: number) => void;
  onCancel: () => void;
}) {
  const { store } = useStore();
  const [editing, setEditing] = useState(false);
  const [attachReceipt, setAttachReceipt] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isTransaction = draft.kind === "transaction";
  const transactionDraft = draft.kind === "transaction" ? draft : null;
  const balanceDraft = draft.kind === "wallet_balance" ? draft : null;

  const [type, setType] = useState<"expense" | "income">(
    transactionDraft?.payload.type === "income" ? "income" : "expense",
  );
  const [amountInput, setAmountInput] = useState(() =>
    formatMoneyInput(String(transactionDraft?.payload.amount ?? balanceDraft?.target_balance ?? "")),
  );
  const [date, setDate] = useState(transactionDraft?.payload.date ?? todayISO());
  const [description, setDescription] = useState(transactionDraft?.payload.description ?? "");
  const [walletId, setWalletId] = useState(
    transactionDraft?.payload.wallet_id ?? balanceDraft?.target_id ?? "",
  );
  const [categoryId, setCategoryId] = useState(transactionDraft?.payload.category_id ?? "");

  if (draft.kind === "clarify") return null;

  const activeWallets = store.wallets.filter((wallet) => !wallet.is_archived);
  const walletOptions = activeWallets.map((wallet) => ({ value: wallet.id, label: wallet.name }));
  if (!walletOptions.some((option) => option.value === walletId) && walletId) {
    const fallbackWallet = store.wallets.find((wallet) => wallet.id === walletId);
    if (fallbackWallet) walletOptions.push({ value: fallbackWallet.id, label: fallbackWallet.name });
  }
  const categories = store.categories.filter(
    (category) => !category.is_archived && category.type === type,
  );
  const categoryOptions = categories.map((category) => ({ value: category.id, label: category.name }));
  const today = todayISO();

  const handleSave = () => {
    setError(null);
    const amount = parseAmount(amountInput);
    if (isTransaction && transactionDraft) {
      if (amount === null) {
        setError("Nominal tidak valid. Contoh: 47500 atau 47.500.");
        return;
      }
      if (!date) {
        setError("Tanggal wajib diisi.");
        return;
      }
      if (date > today) {
        setError("Tanggal tidak boleh di masa depan.");
        return;
      }
      if (!walletId) {
        setError("Pilih dompet.");
        return;
      }
      if (!categoryId) {
        setError("Pilih kategori.");
        return;
      }
      const category = store.categories.find((item) => item.id === categoryId);
      if (!category || category.type !== type) {
        setError("Kategori tidak sesuai dengan jenis transaksi.");
        return;
      }
      onSaveTransaction({
        ...transactionDraft.payload,
        type,
        amount,
        date,
        wallet_id: walletId,
        category_id: categoryId,
        to_wallet_id: null,
        description: description.trim(),
        receipt_data_url: attachReceipt ? (receipt?.dataUrl ?? null) : null,
        receipt_name: attachReceipt ? (receipt?.name ?? null) : null,
      });
      return;
    }
    if (balanceDraft) {
      const target = parseBalanceInput(amountInput);
      if (target === null) {
        setError("Saldo tidak valid. Masukkan angka 0 atau lebih.");
        return;
      }
      if (!walletId) {
        setError("Pilih dompet.");
        return;
      }
      onSaveBalance(walletId, target);
    }
  };

  const handleTypeChange = (next: "expense" | "income") => {
    setType(next);
    setCategoryId("");
    setError(null);
  };

  return (
    <div className="min-w-0 space-y-3 rounded-2xl border border-primary/35 bg-surface-2/70 p-3 text-sm">
      <div className="flex items-start gap-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
          {isTransaction ? <Check className="size-4" aria-hidden="true" /> : <Pencil className="size-4" aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">
            {isTransaction ? "Konfirmasi transaksi dari gambar" : "Konfirmasi ubah saldo dompet"}
          </p>
          <p className="text-xs text-muted-foreground">
            {draft.kind === "transaction"
              ? `${draft.summary} Keyakinan bacaan: ${CONFIDENCE_LABELS[draft.confidence] ?? "cukup yakin"}.`
              : `${draft.summary} Keyakinan bacaan: ${CONFIDENCE_LABELS[draft.confidence] ?? "cukup yakin"}.`}
          </p>
        </div>
      </div>

      {receipt ? (
        <div className="flex min-w-0 items-center gap-2 rounded-xl border border-line bg-bg/60 p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={receipt.dataUrl}
            alt="Pratinjau gambar yang dikirim"
            className="size-12 shrink-0 rounded-lg border border-line object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-ink">{receipt.name}</p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <ImageIcon className="size-3.5 shrink-0" aria-hidden="true" />
              Belum disimpan sampai kamu menekan tombol simpan.
            </p>
          </div>
        </div>
      ) : null}

      {isTransaction && receipt ? (
        <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line bg-bg/60 px-2.5 py-2 text-xs text-ink">
          <input
            type="checkbox"
            checked={attachReceipt}
            onChange={(event) => setAttachReceipt(event.target.checked)}
            className="size-4 shrink-0 accent-[var(--primary)]"
          />
          <span className="min-w-0">Simpan foto sebagai bukti transaksi</span>
        </label>
      ) : null}

      {draft.kind === "transaction" && draft.items.length > 0 ? (
        <ul className="space-y-1 rounded-xl border border-line bg-bg/60 p-2.5 text-xs">
          {draft.items.slice(0, 5).map((item, index) => (
            <li key={`${item.name}-${index}`} className="flex items-start justify-between gap-2">
              <span className="min-w-0 break-words text-muted-foreground">{item.name}</span>
              <span className="shrink-0 tabular text-ink">{formatRupiah(item.amount)}</span>
            </li>
          ))}
          {draft.items.length > 5 ? (
            <li className="text-muted-foreground">+{draft.items.length - 5} item lainnya</li>
          ) : null}
        </ul>
      ) : null}

      {draft.note ? <p className="text-xs text-muted-foreground">{draft.note}</p> : null}

      {editing ? (
        <div className="space-y-3 border-t border-line pt-3">
          {isTransaction ? (
            <>
              <Field label="Jenis transaksi">
                <SegmentedControl
                  ariaLabel="Jenis transaksi"
                  value={type}
                  onChange={handleTypeChange}
                  options={[
                    { value: "expense", label: "Pengeluaran" },
                    { value: "income", label: "Pemasukan" },
                  ]}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Nominal" htmlFor="receipt-amount">
                  <Input
                    id="receipt-amount"
                    inputMode="decimal"
                    value={amountInput}
                    onChange={(event) => {
                      setAmountInput(formatMoneyInput(event.target.value));
                      setError(null);
                    }}
                    className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                  />
                </Field>
                <Field label="Tanggal" htmlFor="receipt-date">
                  <Input
                    id="receipt-date"
                    type="date"
                    max={today}
                    value={date}
                    onChange={(event) => {
                      setDate(event.target.value);
                      setError(null);
                    }}
                    className="field-base h-11"
                  />
                </Field>
              </div>
              <Field label="Deskripsi" htmlFor="receipt-description">
                <Input
                  id="receipt-description"
                  maxLength={160}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Dompet" htmlFor="receipt-wallet">
                  <ModernSelect
                    id="receipt-wallet"
                    className="h-11"
                    value={walletId}
                    ariaLabel="Dompet"
                    onChange={(next) => {
                      setWalletId(next);
                      setError(null);
                    }}
                    options={walletOptions}
                  />
                </Field>
                <Field label="Kategori" htmlFor="receipt-category">
                  <ModernSelect
                    id="receipt-category"
                    className="h-11"
                    value={categoryId}
                    ariaLabel="Kategori"
                    onChange={(next) => {
                      setCategoryId(next);
                      setError(null);
                    }}
                    options={[{ value: "", label: "Pilih kategori" }, ...categoryOptions]}
                  />
                </Field>
              </div>
            </>
          ) : (
            <>
              <Field label="Dompet" htmlFor="receipt-balance-wallet">
                <ModernSelect
                  id="receipt-balance-wallet"
                  className="h-11"
                  value={walletId}
                  ariaLabel="Dompet"
                  onChange={(next) => {
                    setWalletId(next);
                    setError(null);
                  }}
                  options={walletOptions}
                />
              </Field>
              <Field label="Saldo baru" htmlFor="receipt-balance-amount">
                <Input
                  id="receipt-balance-amount"
                  inputMode="decimal"
                  value={amountInput}
                  onChange={(event) => {
                    setAmountInput(formatMoneyInput(event.target.value));
                    setError(null);
                  }}
                  className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                />
              </Field>
            </>
          )}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-2 text-xs text-danger">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2 border-t border-line pt-3">
        <Button
          type="button"
          className={cn("h-10 min-w-0 flex-1 rounded-xl px-3 text-sm")}
          disabled={saving}
          onClick={handleSave}
        >
          {saving ? "Menyimpan..." : isTransaction ? "Simpan transaksi" : "Simpan saldo"}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-10 rounded-xl border-line px-3 text-sm"
          disabled={saving}
          onClick={() => {
            setEditing((current) => !current);
            setError(null);
          }}
        >
          {editing ? "Tutup ubah" : "Ubah"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-10 rounded-xl px-3 text-sm"
          disabled={saving}
          onClick={onCancel}
        >
          <X className="size-4" aria-hidden="true" />
          Batal
        </Button>
      </div>
    </div>
  );
}
