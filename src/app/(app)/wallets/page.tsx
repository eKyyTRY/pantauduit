"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  Pencil,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  ConfirmDialog,
  IconBadge,
  PageHeader,
  StatusBadge,
} from "@/components/controls";
import { KpiCard } from "@/components/kpi-card";
import { Money } from "@/components/money";
import { DynamicIcon } from "@/components/icons";
import { EmptyState, PageSkeleton } from "@/components/states";
import { useTransactionDialog } from "@/components/app/transaction-dialog";
import { WalletDialog } from "@/components/app/wallet-dialog";
import { UpgradeNotice } from "@/components/plan-gate";
import { useStore } from "@/lib/store";
import { getActiveWallets, getWalletTotal } from "@/lib/finance";
import { hasCapacity, limitMessage } from "@/lib/entitlements";
import { WALLET_TYPE_LABELS } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import type { Wallet } from "@/lib/types";

export default function WalletsPage() {
  const { store, ready, archiveWallet, deleteWallet, setDefaultWallet, entitlements } = useStore();
  const { openTransactionDialog } = useTransactionDialog();
  const { t } = useI18n();

  const [dialog, setDialog] = useState<{ open: boolean; editing: Wallet | null }>({ open: false, editing: null });
  const [deleteTarget, setDeleteTarget] = useState<Wallet | null>(null);

  const activeWallets = useMemo(() => getActiveWallets(store), [store]);
  const archivedWallets = useMemo(() => store.wallets.filter((wallet) => wallet.is_archived), [store]);
  const totalBalance = useMemo(() => getWalletTotal(store), [store]);

  if (!ready) return <PageSkeleton />;

  const usedWalletIds = new Set<string>();
  for (const tx of store.transactions) {
    usedWalletIds.add(tx.wallet_id);
    if (tx.to_wallet_id) usedWalletIds.add(tx.to_wallet_id);
  }

  const targetHasTransactions = deleteTarget ? usedWalletIds.has(deleteTarget.id) : false;
  const walletAtLimit = !hasCapacity(activeWallets.length, entitlements.maxWallets);
  const walletLimitMessage = limitMessage(entitlements, "dompet aktif", entitlements.maxWallets);

  const handleArchive = async (wallet: Wallet, archived: boolean) => {
    const result = await archiveWallet(wallet.id, archived);
    if (result.ok) toast.success(result.message ?? t("Dompet diperbarui."));
    else toast.error(result.error ?? t("Dompet gagal diperbarui."));
  };

  const handleSetDefault = async (wallet: Wallet) => {
    const result = await setDefaultWallet(wallet.id);
    if (result.ok) toast.success(result.message ?? t("Dompet default diperbarui."));
    else toast.error(result.error ?? t("Dompet default gagal diubah."));
  };

  const renderActions = (wallet: Wallet) => (
    <div className="flex flex-wrap items-center gap-1">
      {!wallet.is_archived && !wallet.is_default ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 text-muted-foreground hover:text-warning sm:size-9"
          aria-label={`Jadikan ${wallet.name} dompet default`}
          title={t("Jadikan default")}
          onClick={() => void handleSetDefault(wallet)}
        >
          <Star className="size-4" aria-hidden="true" />
        </Button>
      ) : !wallet.is_archived ? (
        <span className="size-11 sm:size-9" aria-hidden="true" />
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 text-muted-foreground hover:text-ink sm:size-9"
        aria-label={`Ubah dompet ${wallet.name}`}
        title={t("Ubah")}
        onClick={() => setDialog({ open: true, editing: wallet })}
      >
        <Pencil className="size-4" aria-hidden="true" />
      </Button>
      {wallet.is_archived ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 text-muted-foreground hover:text-primary sm:size-9"
          aria-label={`Aktifkan kembali dompet ${wallet.name}`}
          title={t("Aktifkan kembali")}
          onClick={() => void handleArchive(wallet, false)}
        >
          <ArchiveRestore className="size-4" aria-hidden="true" />
        </Button>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 text-muted-foreground hover:text-ink sm:size-9"
          aria-label={`Arsipkan dompet ${wallet.name}`}
          title={t(wallet.is_default ? "Pilih dompet default lain sebelum mengarsipkan" : "Arsipkan")}
          onClick={() => void handleArchive(wallet, true)}
        >
          <Archive className="size-4" aria-hidden="true" />
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 text-muted-foreground hover:text-danger sm:size-9"
        aria-label={`Hapus dompet ${wallet.name}`}
        title={t("Hapus")}
        onClick={() => setDeleteTarget(wallet)}
      >
        <Trash2 className="size-4" aria-hidden="true" />
      </Button>
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dompet"
        description="Kelola akun dan saldo di satu tempat."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-xl border-line"
              onClick={() => openTransactionDialog({ type: "transfer" })}
            >
              <ArrowLeftRight className="size-4" aria-hidden="true" />
              {t("Transfer")}
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-10 rounded-xl px-3.5"
              disabled={walletAtLimit}
              title={walletAtLimit ? walletLimitMessage : undefined}
              onClick={() => setDialog({ open: true, editing: null })}
            >
              <Plus className="size-4" aria-hidden="true" />
              {t("Tambah dompet")}
            </Button>
          </>
        }
      />

      {walletAtLimit ? <UpgradeNotice message={walletLimitMessage} compact /> : null}

      <section aria-label="Ringkasan dompet" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard featured label="Total Saldo Aktif" value={<Money value={totalBalance} />} />
        <KpiCard
          label="Dompet Aktif"
          value={<span className="tabular">{activeWallets.length}</span>}
          sublabel={`${archivedWallets.length} ${t("arsip")}`}
        />
        <KpiCard
          label="Saldo Tertinggi"
          value={
            activeWallets.length > 0 ? (
              <Money value={Math.max(...activeWallets.map((wallet) => wallet.current_balance))} />
            ) : (
              "-"
            )
          }
          sublabel={
            activeWallets.length > 0
              ? [...activeWallets].sort((a, b) => b.current_balance - a.current_balance)[0].name
              : "-"
          }
        />
        <KpiCard
          className="col-span-2 sm:col-span-1"
          label="Saldo Negatif"
          value={<span className="tabular">{activeWallets.filter((wallet) => wallet.current_balance < 0).length}</span>}
          sublabel={t("Di bawah nol")}
        />
      </section>

      {store.wallets.length === 0 ? (
        <EmptyState
          icon={<DynamicIcon name="wallet" className="size-5" />}
          title="Belum ada dompet"
          action={
            <Button type="button" size="sm" className="rounded-xl" onClick={() => setDialog({ open: true, editing: null })}>
              <Plus className="size-4" aria-hidden="true" />
              {t("Tambah dompet")}
            </Button>
          }
          className="py-14"
        />
      ) : (
        <section className="card-panel p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Aktif")}</h2>
          </div>
          {activeWallets.length === 0 ? (
            <EmptyState
              title="Tidak ada dompet aktif"
            />
          ) : (
            <ul className="divide-y divide-line">
              {activeWallets.map((wallet) => (
                <li key={wallet.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <IconBadge icon={<DynamicIcon name={wallet.icon} className="size-4" />} color={wallet.color} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/wallets/${wallet.id}`}
                          className="truncate text-sm font-semibold text-ink hover:text-primary"
                        >
                          {wallet.name}
                        </Link>
                        {wallet.is_default ? <StatusBadge tone="success">{t("Default")}</StatusBadge> : null}
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {t(WALLET_TYPE_LABELS[wallet.type])}
                        {wallet.institution ? ` · ${wallet.institution}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                    <Money
                      value={wallet.current_balance}
                      className={cn(
                        "shrink-0 text-right text-base font-bold sm:min-w-[9rem]",
                        wallet.current_balance < 0 ? "text-danger" : "text-ink",
                      )}
                    />
                    {renderActions(wallet)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {archivedWallets.length > 0 ? (
        <section className="card-panel p-4 sm:p-5">
          <h2 className="mb-3 text-sm font-semibold tracking-tight text-ink">{t("Arsip")}</h2>
          <ul className="divide-y divide-line">
            {archivedWallets.map((wallet) => (
              <li key={wallet.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <IconBadge
                    icon={<DynamicIcon name={wallet.icon} className="size-4" />}
                    color={wallet.color}
                    className="opacity-60"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/wallets/${wallet.id}`}
                        className="truncate text-sm font-medium text-muted-foreground hover:text-ink"
                      >
                        {wallet.name}
                      </Link>
                      <StatusBadge tone="neutral">{t("Arsip")}</StatusBadge>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {t(WALLET_TYPE_LABELS[wallet.type])}
                      {wallet.institution ? ` · ${wallet.institution}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                  <Money
                    value={wallet.current_balance}
                    className="shrink-0 text-right text-sm font-semibold text-muted-foreground sm:min-w-[9rem]"
                  />
                  {renderActions(wallet)}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {dialog.open ? (
        <WalletDialog
          key={dialog.editing?.id ?? "new"}
          editing={dialog.editing}
          onClose={() => setDialog({ open: false, editing: null })}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t(targetHasTransactions ? "Dompet punya riwayat transaksi" : "Hapus dompet?")}
        description={
          deleteTarget
            ? targetHasTransactions
              ? `"${deleteTarget.name}" dipakai transaksi. Arsipkan agar riwayat tetap utuh.`
              : `"${deleteTarget.name}" akan dihapus permanen.`
            : ""
        }
        confirmLabel={t(targetHasTransactions ? "Arsipkan" : "Hapus")}
        destructive={!targetHasTransactions}
        onConfirm={() => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          setDeleteTarget(null);
          void (async () => {
            if (targetHasTransactions) {
              const result = await archiveWallet(target.id, true);
              if (result.ok) toast.success(result.message ?? t("Dompet diarsipkan."));
              else toast.error(result.error ?? t("Dompet gagal diarsipkan."));
            } else {
              const result = await deleteWallet(target.id);
              if (result.ok) toast.success(result.message ?? t("Dompet dihapus."));
              else toast.error(result.error ?? t("Dompet gagal dihapus."));
            }
          })();
        }}
      />
    </div>
  );
}
