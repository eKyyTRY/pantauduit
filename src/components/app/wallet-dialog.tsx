"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, Field } from "@/components/controls";
import { ModernSelect } from "@/components/modern-select";
import { useMoney } from "@/components/money";
import { DynamicIcon } from "@/components/icons";
import { ColorPicker } from "@/components/color-picker";
import { useStore } from "@/lib/store";
import { formatMoneyInput, formatRupiah, parseAmount } from "@/lib/format";
import {
  isValidHexColor,
  PALETTE,
  WALLET_ICONS,
  WALLET_TYPE_LABELS,
  WALLET_TYPES,
  type WalletFormInput,
} from "@/lib/validation";
import { cn } from "@/lib/utils";
import type { Wallet, WalletType } from "@/lib/types";
import { useI18n } from "@/lib/i18n";

export function parseBalanceInput(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (/^0+([.,]0+)?$/.test(trimmed)) return 0;
  return parseAmount(trimmed);
}

export function WalletDialog({ editing, onClose }: { editing: Wallet | null; onClose: () => void }) {
  const { t } = useI18n();
  const { saveWallet } = useStore();
  const { format } = useMoney();
  const [name, setName] = useState(editing?.name ?? "");
  const [type, setType] = useState<WalletType>(editing?.type ?? "bank");
  const [institution, setInstitution] = useState(editing?.institution ?? "");
  const [initialText, setInitialText] = useState(
    editing ? formatMoneyInput(String(editing.initial_balance)) : "",
  );
  const [color, setColor] = useState(
    editing?.color && isValidHexColor(editing.color) ? editing.color.toUpperCase() : PALETTE[0],
  );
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
        <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:p-5 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">
              {editing ? "Ubah dompet" : "Tambah dompet"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Dompet adalah sumber penyimpanan uang: rekening bank, dompet digital, tunai, atau lainnya.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Field label={t("Nama dompet")} htmlFor="wallet-name" error={error}>
              <Input
                id="wallet-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t("Contoh: BCA Tabungan")}
                maxLength={60}
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("Jenis dompet")} htmlFor="wallet-type">
                <ModernSelect
                  id="wallet-type"
                  className="h-10"
                  value={type}
                  ariaLabel={t("Jenis dompet")}
                  onChange={(next) => setType(next as WalletType)}
                  options={WALLET_TYPES.map((item) => ({ value: item, label: WALLET_TYPE_LABELS[item] }))}
                />
              </Field>
              <Field label={t("Institusi (opsional)")} htmlFor="wallet-institution">
                <Input
                  id="wallet-institution"
                  value={institution}
                  onChange={(event) => setInstitution(event.target.value)}
                  placeholder={t("Contoh: BCA, DANA")}
                  maxLength={40}
                  className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                />
              </Field>
            </div>
            <Field
              label={t("Saldo awal")}
              htmlFor="wallet-balance"
              hint={
                parsedBalance !== null
                  ? `Terbaca: ${formatRupiah(parsedBalance)}`
                  : "Contoh: 1.500.000, 1,5jt, 500rb"
              }
            >
              <Input
                id="wallet-balance"
                value={initialText}
                onChange={(event) => setInitialText(formatMoneyInput(event.target.value))}
                placeholder="0"
                inputMode="decimal"
                className="h-11 rounded-xl border-line bg-surface-2 px-3 text-base text-ink sm:h-10 sm:text-sm"
              />
            </Field>
            <Field label={t("Warna")} htmlFor="wallet-color">
              <ColorPicker
                id="wallet-color"
                value={color}
                onChange={setColor}
                ariaLabel="Pilih warna dompet"
              />
            </Field>
            <Field label={t("Ikon")} htmlFor="wallet-icon">
              <div id="wallet-icon" className="flex flex-wrap gap-2" role="group" aria-label={t("Pilih ikon dompet")}>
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
        title={t("Ubah saldo awal dompet?")}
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
        confirmLabel={t("Ubah saldo awal")}
        destructive={false}
        onConfirm={() => void persist(pendingBalance)}
      />
    </>
  );
}
