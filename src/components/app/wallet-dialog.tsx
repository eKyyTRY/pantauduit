"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, Field } from "@/components/controls";
import { ModernSelect } from "@/components/modern-select";
import { MoneyInput } from "@/components/money-input";
import { useMoney } from "@/components/money";
import { DynamicIcon } from "@/components/icons";
import { ColorPicker } from "@/components/color-picker";
import { useStore } from "@/lib/store";
import { formatMoneyInput, formatRupiah, parseBalanceInput } from "@/lib/format";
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

export { parseBalanceInput };



export function WalletDialog({ editing, onClose }: { editing: Wallet | null; onClose: () => void }) {
  const { t } = useI18n();
  const { saveWallet, setWalletBalance } = useStore();
  const { format } = useMoney();
  const [name, setName] = useState(editing?.name ?? "");
  const [type, setType] = useState<WalletType>(editing?.type ?? "bank");
  const [institution, setInstitution] = useState(editing?.institution ?? "");
  const [initialText, setInitialText] = useState(
    editing ? formatMoneyInput(String(editing.initial_balance)) : "",
  );
  const [currentText, setCurrentText] = useState(
    editing ? formatMoneyInput(String(editing.current_balance)) : "",
  );
  const [color, setColor] = useState(
    editing?.color && isValidHexColor(editing.color) ? editing.color.toUpperCase() : PALETTE[0],
  );
  const [icon, setIcon] = useState(editing?.icon ?? "landmark");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingBalance, setPendingBalance] = useState<{ initial: number; current: number } | null>(null);

  const parsedInitial = parseBalanceInput(initialText);
  const parsedCurrent = editing ? parseBalanceInput(currentText) : parsedInitial;

  const persist = async (balance: { initial: number; current: number }) => {
    if (saving) return;
    setSaving(true);
    const input: WalletFormInput = {
      name,
      type,
      institution,
      initial_balance: balance.initial,
      color,
      icon,
    };
    const result = await saveWallet(input, editing?.id);
    if (!result.ok) {
      setSaving(false);
      setError(result.error ?? "Dompet gagal disimpan.");
      return;
    }
    if (editing && balance.current !== editing.current_balance) {
      const balanceResult = await setWalletBalance(editing.id, balance.current);
      if (!balanceResult.ok) {
        setSaving(false);
        setError(balanceResult.error ?? "Saldo dompet gagal diperbarui.");
        return;
      }
    }
    setSaving(false);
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
    if (parsedInitial === null) {
      setError("Saldo awal tidak valid. Contoh: 1500000 atau 1,5jt.");
      return;
    }
    if (parsedCurrent === null) {
      setError("Saldo saat ini tidak valid. Contoh: 1500000 atau 1,5jt.");
      return;
    }
    if (
      editing &&
      (parsedInitial !== editing.initial_balance || parsedCurrent !== editing.current_balance)
    ) {
      setPendingBalance({ initial: parsedInitial, current: parsedCurrent });
      setConfirmOpen(true);
      return;
    }
    void persist({ initial: parsedInitial, current: parsedCurrent });
  };

  const initialDiff = editing && pendingBalance ? pendingBalance.initial - editing.initial_balance : 0;
  const initialChanged = initialDiff !== 0;
  const currentChanged = Boolean(editing && pendingBalance && pendingBalance.current !== editing.current_balance);
  const currentAfter = editing
    ? currentChanged
      ? pendingBalance?.current ?? editing.current_balance
      : editing.current_balance + initialDiff
    : pendingBalance?.current ?? 0;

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
            {editing ? (
              <Field
                label={t("Saldo saat ini")}
                htmlFor="wallet-current-balance"
                hint={
                  parsedCurrent !== null
                    ? `Terbaca: ${formatRupiah(parsedCurrent)}`
                    : "Contoh: 1.500.000, 1,5jt, 500rb"
                }
              >
                <MoneyInput
                  id="wallet-current-balance"
                  value={currentText}
                  onValueChange={setCurrentText}
                  placeholder="0"
                  className="h-11 rounded-xl border-line bg-surface-2 px-3 text-base text-ink sm:h-10 sm:text-sm"
                />
              </Field>
            ) : null}
            <Field
              label={t("Saldo awal")}
              htmlFor="wallet-balance"
              hint={
                parsedInitial !== null
                  ? `Terbaca: ${formatRupiah(parsedInitial)}`
                  : "Contoh: 1.500.000, 1,5jt, 500rb"
              }
            >
              <MoneyInput
                id="wallet-balance"
                value={initialText}
                onValueChange={setInitialText}
                placeholder="0"
                className="h-11 rounded-xl border-line bg-surface-2 px-3 text-base text-ink sm:h-10 sm:text-sm"
              />
            </Field>
            {editing ? (
              <p className="text-xs text-muted-foreground">
                {t(
                  "Mengubah saldo saat ini menyesuaikan selisih tanpa mengubah riwayat transaksi. Mengubah saldo awal menghitung ulang saldo saat ini dari seluruh transaksi.",
                )}
              </p>
            ) : null}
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
        title={t(initialChanged ? "Ubah saldo awal dompet?" : "Ubah saldo dompet?")}
        description={
          <span className="block space-y-1">
            {initialChanged && editing && pendingBalance ? (
              <span className="block">
                Saldo awal berubah dari {format(editing.initial_balance)} menjadi {format(pendingBalance.initial)}.
              </span>
            ) : null}
            {currentChanged && editing && pendingBalance ? (
              <span className="block">
                Saldo saat ini berubah dari {format(editing.current_balance)} menjadi {format(pendingBalance.current)}{" "}
                (selisih {format(pendingBalance.current - editing.current_balance, { signed: true })}).
              </span>
            ) : initialChanged && editing ? (
              <span className="block">
                Saldo saat ini akan menjadi {format(currentAfter)} (selisih{" "}
                {format(currentAfter - editing.current_balance, { signed: true })}).
              </span>
            ) : null}
            <span className="block">
              Riwayat transaksi tidak berubah dan tidak ada transaksi yang dibuat atau dihapus.
            </span>
          </span>
        }
        confirmLabel={t(initialChanged ? "Ubah saldo awal" : "Ubah saldo")}
        destructive={false}
        onConfirm={() => {
          if (pendingBalance) void persist(pendingBalance);
        }}
      />
    </>
  );
}
