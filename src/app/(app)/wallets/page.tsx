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
import { useStore } from "@/lib/store";
import { getActiveWallets, getWalletTotal } from "@/lib/finance";
import { WALLET_TYPE_LABELS } from "@/lib/validation";
import { cn } from "@/lib/utils";
import type { Wallet } from "@/lib/types";

export default function WalletsPage() {
  const { store, ready, archiveWallet, deleteWallet, setDefaultWallet } = useStore();
  const { openTransactionDialog } = useTransactionDialog();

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

  const handleArchive = (wallet: Wallet, archived: boolean) => {
    const result = archiveWallet(wallet.id, archived);
    if (result.ok) toast.success(result.message ?? "Dompet diperbarui.");
    else toast.error(result.error ?? "Dompet gagal diperbarui.");
  };

  const handleSetDefault = (wallet: Wallet) => {
    const result = setDefaultWallet(wallet.id);
    if (result.ok) toast.success(result.message ?? "Dompet default diperbarui.");
    else toast.error(result.error ?? "Dompet default gagal diubah.");
  };

  const renderActions = (wallet: Wallet) => (
    <div className="flex items-center gap-1">
      {!wallet.is_archived && !wallet.is_default ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 text-muted-foreground hover:text-warning"
          aria-label={`Jadikan ${wallet.name} dompet default`}
          title="Jadikan default"
          onClick={() => handleSetDefault(wallet)}
        >
          <Star className="size-4" aria-hidden="true" />
        </Button>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-9 text-muted-foreground hover:text-ink"
        aria-label={`Edit dompet ${wallet.name}`}
        title="Edit"
        onClick={() => setDialog({ open: true, editing: wallet })}
      >
        <Pencil className="size-4" aria-hidden="true" />
      </Button>
      {wallet.is_archived ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 text-muted-foreground hover:text-primary"
          aria-label={`Aktifkan kembali dompet ${wallet.name}`}
          title="Aktifkan kembali"
          onClick={() => handleArchive(wallet, false)}
        >
          <ArchiveRestore className="size-4" aria-hidden="true" />
        </Button>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 text-muted-foreground hover:text-ink"
          aria-label={`Arsipkan dompet ${wallet.name}`}
          title={wallet.is_default ? "Pilih dompet default lain sebelum mengarsipkan" : "Arsipkan"}
          onClick={() => handleArchive(wallet, true)}
        >
          <Archive className="size-4" aria-hidden="true" />
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-9 text-muted-foreground hover:text-danger"
        aria-label={`Hapus dompet ${wallet.name}`}
        title="Hapus"
        onClick={() => setDeleteTarget(wallet)}
      >
        <Trash2 className="size-4" aria-hidden="true" />
      </Button>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dompet"
        description="Kelola sumber penyimpanan uang Anda. Total saldo hanya menghitung dompet aktif dan sama dengan angka di dashboard."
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
              Transfer
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-10 rounded-xl px-3.5"
              onClick={() => setDialog({ open: true, editing: null })}
            >
              <Plus className="size-4" aria-hidden="true" />
              Tambah Dompet
            </Button>
          </>
        }
      />

      <section aria-label="Ringkasan dompet" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard featured label="Total Saldo Aktif" value={<Money value={totalBalance} />} />
        <KpiCard
          label="Dompet Aktif"
          value={<span className="tabular">{activeWallets.length}</span>}
          sublabel={`${archivedWallets.length} dompet diarsipkan`}
        />
        <KpiCard
          label="Saldo Tertinggi"
          value={
            activeWallets.length > 0 ? (
              <Money value={Math.max(...activeWallets.map((wallet) => wallet.current_balance))} />
            ) : (
              "—"
            )
          }
          sublabel={
            activeWallets.length > 0
              ? [...activeWallets].sort((a, b) => b.current_balance - a.current_balance)[0].name
              : "Belum ada dompet"
          }
        />
        <KpiCard
          label="Saldo Negatif"
          value={<span className="tabular">{activeWallets.filter((wallet) => wallet.current_balance < 0).length}</span>}
          sublabel="Dompet dengan saldo di bawah nol ditandai merah"
        />
      </section>

      {store.wallets.length === 0 ? (
        <EmptyState
          icon={<DynamicIcon name="wallet" className="size-5" />}
          title="Belum ada dompet"
          description="Tambahkan dompet pertama, misalnya rekening bank, dompet digital, atau uang tunai."
          action={
            <Button type="button" size="sm" className="rounded-xl" onClick={() => setDialog({ open: true, editing: null })}>
              <Plus className="size-4" aria-hidden="true" />
              Tambah dompet pertama
            </Button>
          }
          className="py-14"
        />
      ) : (
        <section className="card-panel p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-ink">Dompet aktif</h2>
              <p className="text-xs text-muted-foreground">
                {activeWallets.length} dompet aktif. Klik nama dompet untuk melihat grafik saldo dan riwayat transaksi.
              </p>
            </div>
          </div>
          {activeWallets.length === 0 ? (
            <EmptyState
              title="Tidak ada dompet aktif"
              description="Aktifkan kembali dompet yang diarsipkan atau tambahkan dompet baru."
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
                        {wallet.is_default ? <StatusBadge tone="success">Default</StatusBadge> : null}
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {WALLET_TYPE_LABELS[wallet.type]}
                        {wallet.institution ? ` · ${wallet.institution}` : ""}
                        {wallet.account_number_last4 ? ` · •••• ${wallet.account_number_last4}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    <Money
                      value={wallet.current_balance}
                      className={cn(
                        "text-base font-bold",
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
          <div className="mb-3 space-y-1">
            <h2 className="text-base font-semibold text-ink">Dompet diarsipkan</h2>
            <p className="text-xs text-muted-foreground">
              Tidak dihitung dalam total saldo dan tidak muncul di form transaksi baru. Riwayatnya tetap tampil di
              laporan.
            </p>
          </div>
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
                      <StatusBadge tone="neutral">Arsip</StatusBadge>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {WALLET_TYPE_LABELS[wallet.type]}
                      {wallet.institution ? ` · ${wallet.institution}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 sm:justify-end">
                  <Money value={wallet.current_balance} className="text-sm font-semibold text-muted-foreground" />
                  {renderActions(wallet)}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="text-xs text-muted-foreground">
        Transfer antardompet memindahkan saldo tanpa mengubah total pemasukan atau pengeluaran. Hanya 4 digit terakhir
        nomor rekening yang disimpan.
      </p>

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
        title={targetHasTransactions ? "Dompet punya riwayat transaksi" : "Hapus dompet?"}
        description={
          deleteTarget
            ? targetHasTransactions
              ? `Dompet "${deleteTarget.name}" dipakai transaksi. Dompet tidak dapat dihapus permanen agar riwayat tetap utuh. Arsipkan dompet ini sebagai gantinya.`
              : `Dompet "${deleteTarget.name}" akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`
            : ""
        }
        confirmLabel={targetHasTransactions ? "Arsipkan dompet" : "Hapus dompet"}
        destructive={!targetHasTransactions}
        onConfirm={() => {
          if (!deleteTarget) return;
          if (targetHasTransactions) {
            const result = archiveWallet(deleteTarget.id, true);
            if (result.ok) toast.success(result.message ?? "Dompet diarsipkan.");
            else toast.error(result.error ?? "Dompet gagal diarsipkan.");
          } else {
            const result = deleteWallet(deleteTarget.id);
            if (result.ok) toast.success(result.message ?? "Dompet dihapus.");
            else toast.error(result.error ?? "Dompet gagal dihapus.");
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
