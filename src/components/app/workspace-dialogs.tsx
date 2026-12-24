"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, SegmentedControl } from "@/components/controls";
import { InlineError } from "@/components/states";
import { DynamicIcon } from "@/components/icons";
import { ColorPicker } from "@/components/color-picker";
import { ModernSelect } from "@/components/modern-select";
import { parseBalanceInput } from "@/components/app/wallet-dialog";
import { useStore } from "@/lib/store";
import { formatMoneyInput, formatRupiah, isFutureDate, parseAmount, todayISO } from "@/lib/format";
import {
  isValidHexColor,
  PALETTE,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  WALLET_ICONS,
  WALLET_TYPES,
  WALLET_TYPE_LABELS,
  WORKSPACE_INVITE_ROLES,
  WORKSPACE_INVITE_ROLE_LABELS,
  WORKSPACE_KINDS,
  WORKSPACE_KIND_LABELS,
  type WorkspaceFormInput,
  type WorkspaceInviteFormInput,
  type WorkspaceTransactionFormInput,
  type WorkspaceWalletFormInput,
} from "@/lib/validation";
import { getWorkspaceCategories, getWorkspaceWallets } from "@/lib/workspace";
import { cn } from "@/lib/utils";
import type {
  PaymentMethod,
  TransactionType,
  WalletType,
  Workspace,
  WorkspaceInviteCreated,
  WorkspaceInviteRole,
  WorkspaceKind,
  WorkspaceTransaction,
  WorkspaceWallet,
} from "@/lib/types";
import { useI18n } from "@/lib/i18n";

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function WorkspaceDialog({ editing, onClose }: { editing: Workspace | null; onClose: () => void }) {
  const { t } = useI18n();
  const { createWorkspace, updateWorkspace } = useStore();
  const router = useRouter();
  const [name, setName] = useState(editing?.name ?? "");
  const [kind, setKind] = useState<WorkspaceKind>(editing?.kind ?? "family");
  const [kindLabel, setKindLabel] = useState(editing?.kind_label ?? "");
  const [requireApproval, setRequireApproval] = useState(editing?.require_approval ?? false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    if (!name.trim()) {
      setError("Nama ruang wajib diisi.");
      return;
    }
    setSaving(true);
    const input: WorkspaceFormInput = {
      name,
      kind,
      kind_label: kind === "other" ? kindLabel.trim() || null : null,
      require_approval: requireApproval,
    };
    const result = editing ? await updateWorkspace(editing.id, input) : await createWorkspace(input);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Ruang bersama gagal disimpan.");
      return;
    }
    toast.success(result.message ?? (editing ? "Ruang bersama diperbarui." : "Ruang bersama dibuat."));
    onClose();
    if (!editing && result.id) router.push(`/shared/${result.id}`);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">
            {editing ? "Ubah ruang bersama" : "Buat ruang bersama"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Ruang bersama punya dompet dan transaksi sendiri, terpisah dari keuangan pribadi Anda.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Field label={t("Nama ruang")} htmlFor="workspace-name" error={error}>
            <Input
              id="workspace-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("Contoh: Keuangan Rumah Tangga")}
              maxLength={80}
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          <Field label={t("Jenis ruang")} htmlFor="workspace-kind">
            <ModernSelect
              id="workspace-kind"
              value={kind}
              onChange={setKind}
              ariaLabel="Jenis ruang"
              options={WORKSPACE_KINDS.map((item) => ({ value: item, label: WORKSPACE_KIND_LABELS[item] }))}
            />
          </Field>
          {kind === "other" ? (
            <Field
              label={t("Nama jenis ruang (opsional)")}
              htmlFor="workspace-kind-label"
              hint={t("Kosongkan untuk Lainnya")}
            >
              <Input
                id="workspace-kind-label"
                value={kindLabel}
                onChange={(event) => setKindLabel(event.target.value)}
                placeholder={t("Contoh: Komunitas Lari")}
                maxLength={40}
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
          ) : null}
          <label className="flex items-start gap-3 rounded-xl border border-line bg-surface-2/60 p-3">
            <input
              type="checkbox"
              checked={requireApproval}
              onChange={(event) => setRequireApproval(event.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
            />
            <span className="space-y-0.5">
              <span className="block text-sm font-medium text-ink">{t("Perlu persetujuan transaksi")}</span>
              <span className="block text-xs text-muted-foreground">
                Transaksi dari anggota menunggu persetujuan pemilik atau admin sebelum saldo berubah.
              </span>
            </span>
          </label>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-xl border-line"
              disabled={saving}
              onClick={onClose}
            >
              Batal
            </Button>
            <Button type="submit" className="h-10 rounded-xl" disabled={saving}>
              {saving ? "Menyimpan..." : editing ? "Simpan perubahan" : "Buat ruang"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function WorkspaceInviteDialog({
  workspaceId,
  onClose,
}: {
  workspaceId: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { createWorkspaceInvite } = useStore();
  const [role, setRole] = useState<WorkspaceInviteRole>("member");
  const [daysText, setDaysText] = useState("7");
  const [maxUsesText, setMaxUsesText] = useState("");
  const [created, setCreated] = useState<WorkspaceInviteCreated | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const inviteLink = created?.token
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/join/${created.token}`
    : "";

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    const days = Number(daysText);
    if (!Number.isInteger(days) || days < 1 || days > 30) {
      setError("Masa berlaku undangan harus 1 sampai 30 hari.");
      return;
    }
    const maxUses = maxUsesText.trim() === "" ? null : Number(maxUsesText);
    if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) {
      setError("Batas pemakaian harus bilangan bulat lebih dari 0.");
      return;
    }
    setSaving(true);
    const input: WorkspaceInviteFormInput = { role, expires_in_days: days, max_uses: maxUses };
    const result = await createWorkspaceInvite(workspaceId, input);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Link undangan gagal dibuat.");
      return;
    }
    setCreated(result);
    setCopied(false);
    toast.success("Link undangan dibuat.");
  };

  const handleCopy = async () => {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      toast.success("Link undangan disalin.");
    } catch {
      toast.error("Link gagal disalin. Salin manual dari kolom link.");
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">{t("Undang Anggota")}</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Buat link undangan lalu bagikan ke orang yang ingin Anda ajak mencatat bersama.
          </DialogDescription>
        </DialogHeader>

        {created ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">{t("Link undangan")}</p>
              <div className="flex gap-2">
                <Input
                  readOnly
                  value={inviteLink}
                  aria-label={t("Link undangan")}
                  onFocus={(event) => event.currentTarget.select()}
                  className="h-10 min-w-0 flex-1 rounded-xl border-line bg-surface-2 px-3 text-xs text-ink"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 shrink-0 rounded-xl border-line px-3"
                  onClick={() => void handleCopy()}
                >
                  {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                  {copied ? "Disalin" : "Salin"}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Link hanya ditampilkan sekali di layar ini. Jika tertutup, buat link baru.
              </p>
            </div>
            <ul className="space-y-1 rounded-xl border border-line bg-surface-2/50 p-3 text-xs text-muted-foreground">
              <li>
                Peran: <span className="font-medium text-ink">{WORKSPACE_INVITE_ROLE_LABELS[role]}</span>
              </li>
              <li>
                Berlaku sampai:{" "}
                <span className="font-medium text-ink">
                  {created.expires_at
                    ? new Date(created.expires_at).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })
                    : "-"}
                </span>
              </li>
              <li>
                Batas pemakaian:{" "}
                <span className="font-medium text-ink">
                  {created.max_uses === null || created.max_uses === undefined
                    ? "Tanpa batas"
                    : `${created.max_uses} orang`}
                </span>
              </li>
            </ul>
            <div className="flex justify-end">
              <Button type="button" className="h-10 rounded-xl" onClick={onClose}>
                Selesai
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreate} className="space-y-4" noValidate>
            <Field label={t("Peran untuk anggota baru")} htmlFor="invite-role">
              <ModernSelect
                id="invite-role"
                value={role}
                onChange={setRole}
                ariaLabel="Peran untuk anggota baru"
                options={WORKSPACE_INVITE_ROLES.map((item) => ({ value: item, label: WORKSPACE_INVITE_ROLE_LABELS[item] }))}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("Berlaku (hari)")} htmlFor="invite-days" hint={t("1\u201330 hari")}>
                <Input
                  id="invite-days"
                  value={daysText}
                  onChange={(event) => setDaysText(event.target.value.replace(/\D/g, "").slice(0, 2))}
                  inputMode="numeric"
                  placeholder="7"
                  className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                />
              </Field>
              <Field label={t("Batas pemakaian (opsional)")} htmlFor="invite-max-uses" hint={t("Kosongkan untuk tanpa batas")}>
                <Input
                  id="invite-max-uses"
                  value={maxUsesText}
                  onChange={(event) => setMaxUsesText(event.target.value.replace(/\D/g, "").slice(0, 3))}
                  inputMode="numeric"
                  placeholder={t("Tanpa batas")}
                  className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                />
              </Field>
            </div>
            {error ? <InlineError message={error} /> : null}
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-xl border-line"
                disabled={saving}
                onClick={onClose}
              >
                Batal
              </Button>
              <Button type="submit" className="h-10 rounded-xl" disabled={saving}>
                {saving ? "Membuat..." : "Buat link undangan"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function WorkspaceWalletDialog({
  workspaceId,
  editing,
  onClose,
}: {
  workspaceId: string;
  editing: WorkspaceWallet | null;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { saveWorkspaceWallet } = useStore();
  const [name, setName] = useState(editing?.name ?? "");
  const [type, setType] = useState<WalletType>(editing?.type ?? "cash");
  const [institution, setInstitution] = useState(editing?.institution ?? "");
  const [initialText, setInitialText] = useState(editing ? formatMoneyInput(String(editing.initial_balance)) : "");
  const [color, setColor] = useState(
    editing?.color && isValidHexColor(editing.color) ? editing.color.toUpperCase() : PALETTE[0],
  );
  const [icon, setIcon] = useState(editing?.icon ?? "wallet");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const parsedBalance = parseBalanceInput(initialText);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    if (!name.trim()) {
      setError("Nama dompet wajib diisi.");
      return;
    }
    if (parsedBalance === null) {
      setError("Saldo awal tidak valid. Contoh: 500000 atau 1,5jt.");
      return;
    }
    setSaving(true);
    const input: WorkspaceWalletFormInput = {
      name,
      type,
      institution,
      initial_balance: parsedBalance,
      color,
      icon,
    };
    const result = await saveWorkspaceWallet(workspaceId, input, editing?.id);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Dompet bersama gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Dompet bersama disimpan.");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">
            {editing ? "Ubah dompet bersama" : "Tambah dompet bersama"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Dompet bersama dipakai seluruh anggota ruang. Saldo hanya berubah dari transaksi yang disetujui.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Field label={t("Nama dompet")} htmlFor="ws-wallet-name" error={error}>
            <Input
              id="ws-wallet-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("Contoh: Kas Utama")}
              maxLength={80}
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("Jenis dompet")} htmlFor="ws-wallet-type">
              <ModernSelect
                id="ws-wallet-type"
                value={type}
                onChange={setType}
                ariaLabel="Jenis dompet"
                options={WALLET_TYPES.map((item) => ({ value: item, label: WALLET_TYPE_LABELS[item] }))}
              />
            </Field>
            <Field label={t("Institusi (opsional)")} htmlFor="ws-wallet-institution">
              <Input
                id="ws-wallet-institution"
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
            htmlFor="ws-wallet-balance"
            hint={
              parsedBalance !== null
                ? `Terbaca: ${formatRupiah(parsedBalance)}`
                : "Contoh: 500000, 1,5jt, 500rb"
            }
          >
            <Input
              id="ws-wallet-balance"
              value={initialText}
              onChange={(event) => setInitialText(formatMoneyInput(event.target.value))}
              placeholder="0"
              inputMode="decimal"
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          {editing ? (
            <p className="text-xs text-muted-foreground">
              Mengubah saldo awal akan menghitung ulang saldo saat ini dari seluruh transaksi yang disetujui.
            </p>
          ) : null}
          <Field label={t("Warna")} htmlFor="ws-wallet-color">
            <ColorPicker
              id="ws-wallet-color"
              value={color}
              onChange={setColor}
              ariaLabel="Pilih warna dompet"
            />
          </Field>
          <Field label={t("Ikon")} htmlFor="ws-wallet-icon">
            <div id="ws-wallet-icon" className="flex flex-wrap gap-2" role="group" aria-label={t("Pilih ikon dompet")}>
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
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-xl border-line"
              disabled={saving}
              onClick={onClose}
            >
              Batal
            </Button>
            <Button type="submit" className="h-10 rounded-xl" disabled={saving}>
              {saving ? "Menyimpan..." : editing ? "Simpan perubahan" : "Tambah dompet"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function WorkspaceTransactionDialog({
  workspaceId,
  editing,
  defaultType = "expense",
  needsApproval = false,
  onClose,
}: {
  workspaceId: string;
  editing: WorkspaceTransaction | null;
  defaultType?: TransactionType;
  needsApproval?: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { store, createWorkspaceTransaction, updateWorkspaceTransaction } = useStore();
  const wallets = getWorkspaceWallets(store, workspaceId);
  const [type, setType] = useState<TransactionType>(editing?.type ?? defaultType);
  const [amountText, setAmountText] = useState(editing ? formatMoneyInput(String(editing.amount)) : "");
  const [date, setDate] = useState(editing ? editing.occurred_at.slice(0, 10) : todayISO());
  const [walletId, setWalletId] = useState(
    editing?.wallet_id ?? wallets.find((wallet) => wallet.is_default)?.id ?? wallets[0]?.id ?? "",
  );
  const [categoryId, setCategoryId] = useState(editing?.category_id ?? "");
  const [toWalletId, setToWalletId] = useState(
    editing?.to_wallet_id ??
      wallets.find((wallet) => wallet.id !== (editing?.wallet_id ?? wallets.find((item) => item.is_default)?.id ?? wallets[0]?.id))?.id ??
      "",
  );
  const [description, setDescription] = useState(editing?.description ?? "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(editing?.payment_method ?? "cash");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [idempotencyKey] = useState(() => newIdempotencyKey());

  const categories = getWorkspaceCategories(store, workspaceId, type === "transfer" ? undefined : type).filter(
    (category) => category.type === type,
  );
  const effectiveCategoryId = categoryId || categories[0]?.id || "";
  const targetWallets = wallets.filter((wallet) => wallet.id !== walletId);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    setError(null);
    if (nextType === "transfer") {
      setCategoryId("");
      if (!toWalletId || toWalletId === walletId) {
        setToWalletId(wallets.find((wallet) => wallet.id !== walletId)?.id ?? "");
      }
    } else {
      const first = getWorkspaceCategories(store, workspaceId, nextType)[0];
      setCategoryId(first?.id ?? "");
      setToWalletId("");
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    const amount = parseAmount(amountText);
    if (amount === null || amount <= 0) {
      setError("Nominal harus lebih dari 0. Contoh: 50000 atau 50rb.");
      return;
    }
    if (isFutureDate(date)) {
      setError("Tanggal tidak boleh di masa depan.");
      return;
    }
    if (!walletId) {
      setError("Pilih dompet.");
      return;
    }
    if (type === "transfer") {
      if (!toWalletId) {
        setError("Pilih dompet tujuan.");
        return;
      }
      if (toWalletId === walletId) {
        setError("Dompet tujuan tidak boleh sama dengan dompet asal.");
        return;
      }
    } else if (!effectiveCategoryId) {
      setError("Pilih kategori.");
      return;
    }
    const input: WorkspaceTransactionFormInput = {
      type,
      amount,
      date,
      wallet_id: walletId,
      category_id: type === "transfer" ? null : effectiveCategoryId,
      to_wallet_id: type === "transfer" ? toWalletId : null,
      description,
      payment_method: paymentMethod,
    };
    setSaving(true);
    const result = editing
      ? await updateWorkspaceTransaction(editing.id, input)
      : await createWorkspaceTransaction(workspaceId, input, { idempotencyKey });
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Transaksi bersama gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Transaksi bersama disimpan.");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">
            {editing ? "Ubah transaksi Bersama" : "Catat Transaksi Bersama"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Transaksi ini tercatat di ruang bersama dan tidak memengaruhi keuangan pribadi Anda.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <SegmentedControl
            ariaLabel="Jenis transaksi bersama"
            value={type}
            onChange={handleTypeChange}
            options={[
              { value: "expense", label: "Pengeluaran" },
              { value: "income", label: "Pemasukan" },
              { value: "transfer", label: "Transfer" },
            ]}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("Nominal")} htmlFor="ws-tx-amount">
              <Input
                id="ws-tx-amount"
                value={amountText}
                onChange={(event) => setAmountText(formatMoneyInput(event.target.value))}
                placeholder={t("Contoh: 50000")}
                inputMode="decimal"
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <Field label={t("Tanggal")} htmlFor="ws-tx-date">
              <Input
                id="ws-tx-date"
                type="date"
                value={date}
                max={todayISO()}
                onChange={(event) => setDate(event.target.value)}
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={type === "transfer" ? "Dari dompet" : "Dompet"} htmlFor="ws-tx-wallet">
              <ModernSelect
                id="ws-tx-wallet"
                value={walletId}
                onChange={setWalletId}
                ariaLabel={type === "transfer" ? "Dari dompet" : "Dompet"}
                options={wallets.map((wallet) => ({ value: wallet.id, label: wallet.name }))}
              />
            </Field>
            {type === "transfer" ? (
              <Field label={t("Ke dompet")} htmlFor="ws-tx-to-wallet">
                <ModernSelect
                  id="ws-tx-to-wallet"
                  value={toWalletId}
                  onChange={setToWalletId}
                  ariaLabel="Ke dompet"
                  options={[
                    { value: "", label: "Pilih dompet tujuan" },
                    ...targetWallets.map((wallet) => ({ value: wallet.id, label: wallet.name })),
                  ]}
                />
              </Field>
            ) : (
              <Field label={t("Kategori")} htmlFor="ws-tx-category">
                <ModernSelect
                  id="ws-tx-category"
                  value={effectiveCategoryId}
                  onChange={setCategoryId}
                  ariaLabel="Kategori"
                  options={[
                    { value: "", label: "Pilih kategori" },
                    ...categories.map((category) => ({ value: category.id, label: category.name })),
                  ]}
                />
              </Field>
            )}
          </div>
          <Field label={t("Deskripsi (opsional)")} htmlFor="ws-tx-description">
            <Input
              id="ws-tx-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t("Contoh: Iuran bulanan")}
              maxLength={160}
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          <Field label={t("Metode pembayaran")} htmlFor="ws-tx-method">
            <ModernSelect
              id="ws-tx-method"
              value={paymentMethod}
              onChange={setPaymentMethod}
              ariaLabel="Metode pembayaran"
              options={PAYMENT_METHODS.map((method) => ({ value: method, label: PAYMENT_METHOD_LABELS[method] }))}
            />
          </Field>
          {needsApproval && !editing ? (
            <p className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
              Ruang ini memerlukan persetujuan. Transaksi Anda akan menunggu pemilik atau admin sebelum saldo berubah.
            </p>
          ) : null}
          {error ? <InlineError message={error} /> : null}
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-xl border-line"
              disabled={saving}
              onClick={onClose}
            >
              Batal
            </Button>
            <Button type="submit" className="h-10 rounded-xl" disabled={saving}>
              {saving ? "Menyimpan..." : editing ? "Simpan perubahan" : "Simpan transaksi"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
