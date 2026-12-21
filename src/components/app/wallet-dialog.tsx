"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, Field } from "@/components/controls";
import { useMoney } from "@/components/money";
import { DynamicIcon } from "@/components/icons";
import { useStore } from "@/lib/store";
import { formatRupiah, parseAmount } from "@/lib/format";
import {
  PALETTE,
  WALLET_ICONS,
  WALLET_TYPE_LABELS,
  WALLET_TYPES,
  type WalletFormInput,
} from "@/lib/validation";
import { cn } from "@/lib/utils";
import type { Wallet, WalletType } from "@/lib/types";

export function parseBalanceInput(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (/^0+([.,]0+)?$/.test(trimmed)) return 0;
  return parseAmount(trimmed);
}

export function WalletDialog({ editing, onClose }: { editing: Wallet | null; onClose: () => void }) {
  const { saveWallet } = useStore();
  const { format } = useMoney();
  const [name, setName] = useState(editing?.name ?? "");
  const [type, setType] = useState<WalletType>(editing?.type ?? "bank");
  const [institution, setInstitution] = useState(editing?.institution ?? "");
  const [last4, setLast4] = useState(editing?.account_number_last4 ?? "");
  const [initialText, setInitialText] = useState(editing ? String(editing.initial_balance) : "");
  const [color, setColor] = useState(editing?.color ?? PALETTE[0]);
  const [icon, setIcon] = useState(editing?.icon ?? "landmark");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingBalance, setPendingBalance] = useState(0);

  const parsedBalance = parseBalanceInput(initialText);

  const persist = async (balance: number) => {
    if (saving) return;
    setSaving(true);
    const input: WalletFormInput = {
      name,
      type,
      institution,
      account_number_last4: last4,
      initial_balance: balance,
      color,
      icon,
    };
    const result = await saveWallet(input, editing?.id);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Dompet gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Dompet disimpan.");
    onClose();
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Nama dompet wajib diisi.");
      return;
    }
    if (parsedBalance === null) {
      setError("Saldo awal tidak valid. Contoh: 1500000 atau 1,5jt.");
      return;
    }
    if (last4.trim() && !/^\d{4}$/.test(last4.trim())) {
      setError("Nomor rekening hanya boleh 4 digit terakhir.");
      return;
    }
    if (editing && parsedBalance !== editing.initial_balance) {
      setPendingBalance(parsedBalance);
      setConfirmOpen(true);
      return;
    }
    void persist(parsedBalance);
  };

  const balanceDiff = editing ? pendingBalance - editing.initial_balance : 0;
  const currentAfter = editing ? editing.current_balance + balanceDiff : pendingBalance;

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[90vh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-5 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">
              {editing ? "Ubah dompet" : "Tambah dompet"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Dompet adalah sumber penyimpanan uang: rekening bank, dompet digital, tunai, atau lainnya.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Field label="Nama dompet" htmlFor="wallet-name" error={error}>
              <Input
                id="wallet-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Contoh: BCA Tabungan"
                maxLength={60}
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Jenis dompet" htmlFor="wallet-type">
                <select
                  id="wallet-type"
                  className="field-base h-10"
                  value={type}
                  onChange={(event) => setType(event.target.value as WalletType)}
                >
                  {WALLET_TYPES.map((item) => (
                    <option key={item} value={item}>
                      {WALLET_TYPE_LABELS[item]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Institusi (opsional)" htmlFor="wallet-institution">
                <Input
                  id="wallet-institution"
                  value={institution}
                  onChange={(event) => setInstitution(event.target.value)}
                  placeholder="Contoh: BCA, DANA"
                  maxLength={40}
                  className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="4 digit terakhir rekening (opsional)"
                htmlFor="wallet-last4"
                hint="4 digit terakhir"
              >
                <Input
                  id="wallet-last4"
                  value={last4}
                  onChange={(event) => setLast4(event.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="1234"
                  inputMode="numeric"
                  maxLength={4}
                  className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                />
              </Field>
              <Field
                label="Saldo awal"
                htmlFor="wallet-balance"
                hint={
                  parsedBalance !== null
                    ? `Terbaca: ${formatRupiah(parsedBalance)}`
                    : "Contoh: 1500000, 1,5jt, 500rb"
                }
              >
                <Input
                  id="wallet-balance"
                  value={initialText}
                  onChange={(event) => setInitialText(event.target.value)}
                  placeholder="0"
                  inputMode="decimal"
                  className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                />
              </Field>
            </div>
            <Field label="Warna" htmlFor="wallet-color">
              <div id="wallet-color" className="flex flex-wrap gap-2" role="group" aria-label="Pilih warna dompet">
                {PALETTE.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    aria-label={`Warna ${swatch}`}
                    aria-pressed={color === swatch}
                    onClick={() => setColor(swatch)}
                    className={cn(
                      "size-8 rounded-full border-2 transition-transform",
                      color === swatch ? "scale-110 border-ink" : "border-transparent",
                    )}
                    style={{ backgroundColor: swatch }}
                  />
                ))}
              </div>
            </Field>
            <Field label="Ikon" htmlFor="wallet-icon">
              <div id="wallet-icon" className="flex flex-wrap gap-2" role="group" aria-label="Pilih ikon dompet">
                {WALLET_ICONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-label={`Ikon ${item}`}
                    aria-pressed={icon === item}
                    onClick={() => setIcon(item)}
                    className={cn(
                      "inline-flex size-9 items-center justify-center rounded-xl border transition-colors",
                      icon === item
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-line bg-surface-2 text-muted-foreground hover:text-ink",
                    )}
                  >
                    <DynamicIcon name={item} className="size-4" />
                  </button>
                ))}
              </div>
            </Field>
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" className="h-10 rounded-xl border-line" disabled={saving} onClick={onClose}>
                Batal
              </Button>
              <Button type="submit" className="h-10 rounded-xl" disabled={saving}>
                {saving ? "Menyimpan..." : editing ? "Simpan perubahan" : "Tambah dompet"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Ubah saldo awal dompet?"
        description={
          <span className="block space-y-1">
            <span className="block">
              Saldo awal berubah dari {editing ? format(editing.initial_balance) : "-"} menjadi {format(pendingBalance)}.
            </span>
            <span className="block">
              Saldo saat ini akan menjadi {format(currentAfter)} (selisih {format(balanceDiff, { signed: true })}).
              Riwayat transaksi tidak berubah dan tidak ada transaksi yang dibuat atau dihapus.
            </span>
          </span>
        }
        confirmLabel="Ubah saldo awal"
        destructive={false}
        onConfirm={() => void persist(pendingBalance)}
      />
    </>
  );
}
