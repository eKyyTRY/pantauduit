"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Check,
  Link2,
  Pencil,
  Plus,
  Shield,
  Star,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, IconBadge, PageHeader, SegmentedControl, StatusBadge } from "@/components/controls";
import { ModernSelect } from "@/components/modern-select";
import { KpiCard } from "@/components/kpi-card";
import { Money } from "@/components/money";
import { DynamicIcon } from "@/components/icons";
import { EmptyState, PageSkeleton } from "@/components/states";
import {
  WorkspaceDialog,
  WorkspaceInviteDialog,
  WorkspaceTransactionDialog,
  WorkspaceWalletDialog,
} from "@/components/app/workspace-dialogs";
import { useStore } from "@/lib/store";
import {
  canManageWorkspace,
  canWriteWorkspace,
  getWorkspaceById,
  getWorkspaceCategories,
  getWorkspaceCategoryName,
  getWorkspaceKindLabel,
  getWorkspaceMemberContributions,
  getWorkspaceMembers,
  getWorkspacePendingTransactions,
  getWorkspacePeriodSummary,
  getWorkspaceRole,
  getWorkspaceTransactions,
  getWorkspaceWalletName,
  getWorkspaceWalletTotal,
  getWorkspaceWallets,
} from "@/lib/workspace";
import { formatDateID, formatDateTimeID, formatMonthYear } from "@/lib/format";
import {
  PAYMENT_METHOD_LABELS,
  WALLET_TYPE_LABELS,
  WORKSPACE_ROLE_LABELS,
  WORKSPACE_INVITE_ROLE_LABELS,
} from "@/lib/validation";
import { cn } from "@/lib/utils";
import type {
  TransactionType,
  WorkspaceInvite,
  WorkspaceMember,
  WorkspaceTransaction,
  WorkspaceWallet,
} from "@/lib/types";
import { useI18n } from "@/lib/i18n";

type Tab = "summary" | "transactions" | "wallets" | "members" | "settings";

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "??";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function inviteStatus(invite: WorkspaceInvite): { label: string; tone: "success" | "warning" | "danger" | "neutral" } {
  if (invite.revoked_at) return { label: "Dicabut", tone: "neutral" };
  if (new Date(invite.expires_at).getTime() <= Date.now()) return { label: "Kedaluwarsa", tone: "danger" };
  if (invite.max_uses !== null && invite.used_count >= invite.max_uses) {
    return { label: "Penuh", tone: "warning" };
  }
  return { label: "Aktif", tone: "success" };
}

export default function SharedWorkspacePage() {
  const { t } = useI18n();
  const params = useParams<{ id: string }>();
  const workspaceId = params.id;
  const {
    store,
    ready,
    period,
    archiveWorkspace,
    revokeWorkspaceInvite,
    updateWorkspaceMemberRole,
    removeWorkspaceMember,
    transferWorkspaceOwnership,
    archiveWorkspaceWallet,
    deleteWorkspaceWallet,
    setDefaultWorkspaceWallet,
    deleteWorkspaceTransaction,
    approveWorkspaceTransaction,
    rejectWorkspaceTransaction,
  } = useStore();

  const [tab, setTab] = useState<Tab>("summary");
  const [txDialog, setTxDialog] = useState<{ editing: WorkspaceTransaction | null; type: TransactionType } | null>(
    null,
  );
  const [walletDialog, setWalletDialog] = useState<{ editing: WorkspaceWallet | null } | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [deleteTx, setDeleteTx] = useState<WorkspaceTransaction | null>(null);
  const [deleteWallet, setDeleteWallet] = useState<WorkspaceWallet | null>(null);
  const [removeMember, setRemoveMember] = useState<WorkspaceMember | null>(null);
  const [transferTarget, setTransferTarget] = useState<WorkspaceMember | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);

  const summary = useMemo(
    () => getWorkspacePeriodSummary(store, workspaceId, period.year, period.month),
    [store, workspaceId, period],
  );
  const transactions = useMemo(() => getWorkspaceTransactions(store, workspaceId), [store, workspaceId]);
  const pendingTransactions = useMemo(
    () => getWorkspacePendingTransactions(store, workspaceId),
    [store, workspaceId],
  );
  const allWallets = useMemo(() => getWorkspaceWallets(store, workspaceId, true), [store, workspaceId]);
  const members = useMemo(() => getWorkspaceMembers(store, workspaceId), [store, workspaceId]);
  const contributions = useMemo(
    () => getWorkspaceMemberContributions(store, workspaceId, period.year, period.month),
    [store, workspaceId, period],
  );
  const invites = useMemo(
    () =>
      store.workspace_invites
        .filter((invite) => invite.workspace_id === workspaceId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [store.workspace_invites, workspaceId],
  );

  if (!ready) return <PageSkeleton />;

  const workspace = getWorkspaceById(store, workspaceId);
  if (!workspace) {
    return (
      <EmptyState
        icon={<Users className="size-5" aria-hidden="true" />}
        title={t("Ruang bersama tidak ditemukan")}
        description=""
        action={
          <Link
            href="/shared"
            className="inline-flex h-9 items-center justify-center rounded-xl bg-primary px-3.5 text-sm font-medium text-primary-foreground"
          >
            Kembali ke Ruang Bersama
          </Link>
        }
        className="py-14"
      />
    );
  }

  const role = getWorkspaceRole(store, workspaceId, store.profile.id);
  if (!role) {
    return (
      <EmptyState
        icon={<Users className="size-5" aria-hidden="true" />}
        title={t("Anda bukan anggota ruang ini")}
        description=""
        action={
          <Link
            href="/shared"
            className="inline-flex h-9 items-center justify-center rounded-xl bg-primary px-3.5 text-sm font-medium text-primary-foreground"
          >
            Kembali ke Ruang Bersama
          </Link>
        }
        className="py-14"
      />
    );
  }

  const canManage = canManageWorkspace(role);
  const canWrite = canWriteWorkspace(role);
  const isOwner = role === "owner";
  const isArchived = workspace.is_archived;
  const activeWallets = allWallets.filter((wallet) => !wallet.is_archived);
  const archivedWallets = allWallets.filter((wallet) => wallet.is_archived);
  const totalBalance = getWorkspaceWalletTotal(store, workspaceId);
  const periodLabel = formatMonthYear(period.year, period.month);
  const canRecord = canWrite && !isArchived;
  const categories = getWorkspaceCategories(store, workspaceId, undefined, true);

  const runAction = async (call: () => Promise<{ ok: boolean; error?: string; message?: string }>) => {
    const result = await call();
    if (result.ok) toast.success(result.message ?? "Perubahan disimpan.");
    else toast.error(result.error ?? "Tindakan gagal.");
    return result;
  };

  const renderTransactionRow = (tx: WorkspaceTransaction, compact = false) => {
    const isTransfer = tx.type === "transfer";
    const category = categories.find((item) => item.id === tx.category_id);
    const canModify = canRecord && (canManage || tx.created_by === store.profile.id);
    const statusTone = tx.status === "approved" ? "success" : tx.status === "pending" ? "warning" : "danger";
    const statusLabel = tx.status === "approved" ? "Disetujui" : tx.status === "pending" ? "Menunggu" : "Ditolak";
    return (
      <li key={tx.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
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
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-medium text-ink">{tx.description}</p>
              <StatusBadge tone={statusTone}>{statusLabel}</StatusBadge>
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {isTransfer
                ? `${getWorkspaceWalletName(store, workspaceId, tx.wallet_id)} ke ${getWorkspaceWalletName(store, workspaceId, tx.to_wallet_id)}`
                : `${getWorkspaceCategoryName(store, workspaceId, tx.category_id)} · ${getWorkspaceWalletName(store, workspaceId, tx.wallet_id)}`}
              {" · "}
              {tx.created_by_name || "Anggota"}
              {" · "}
              {formatDateID(tx.occurred_at)}
              {compact ? "" : ` · ${PAYMENT_METHOD_LABELS[tx.payment_method] ?? tx.payment_method}`}
            </p>
          </div>
          <Money
            value={tx.type === "expense" ? -tx.amount : tx.amount}
            signed={tx.type !== "transfer"}
            className={cn(
              "text-sm font-semibold sm:hidden",
              tx.type === "expense" ? "text-danger" : tx.type === "income" ? "text-primary" : "text-brand-blue",
            )}
          />
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1 sm:justify-start">
          <Money
            value={tx.type === "expense" ? -tx.amount : tx.amount}
            signed={tx.type !== "transfer"}
            className={cn(
              "mr-2 hidden text-sm font-semibold sm:inline",
              tx.type === "expense" ? "text-danger" : tx.type === "income" ? "text-primary" : "text-brand-blue",
            )}
          />
          {tx.status === "pending" && canManage && !isArchived ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 text-primary hover:bg-primary/10 sm:size-9"
                aria-label={`Setujui transaksi ${tx.description}`}
                title={t("Setujui")}
                onClick={() => void runAction(() => approveWorkspaceTransaction(tx.id))}
              >
                <Check className="size-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 text-danger hover:bg-danger/10 sm:size-9"
                aria-label={`Tolak transaksi ${tx.description}`}
                title={t("Tolak")}
                onClick={() => void runAction(() => rejectWorkspaceTransaction(tx.id))}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </>
          ) : null}
          {canModify ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                aria-label={`Ubah transaksi ${tx.description}`}
                title={t("Edit")}
                onClick={() => setTxDialog({ editing: tx, type: tx.type })}
              >
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 text-muted-foreground hover:text-danger sm:size-9"
                aria-label={`Hapus transaksi ${tx.description}`}
                title={t("Hapus")}
                onClick={() => setDeleteTx(tx)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </>
          ) : null}
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        backHref="/shared"
        title={workspace.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>{getWorkspaceKindLabel(workspace)}</span>
            <StatusBadge tone={isOwner ? "success" : "neutral"}>{WORKSPACE_ROLE_LABELS[role]}</StatusBadge>
            {workspace.require_approval ? <StatusBadge tone="warning">{t("Perlu persetujuan")}</StatusBadge> : null}
            {isArchived ? <StatusBadge tone="neutral">{t("Arsip")}</StatusBadge> : null}
          </span>
        }
        actions={
          <>
            {canRecord ? (
              <Button
                type="button"
                size="sm"
                className="h-10 rounded-xl px-3.5"
                onClick={() => setTxDialog({ editing: null, type: "expense" })}
              >
                <Plus className="size-4" aria-hidden="true" />
                Catat Transaksi
              </Button>
            ) : null}
            {canManage && !isArchived ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 rounded-xl border-line"
                onClick={() => setInviteOpen(true)}
              >
                <UserPlus className="size-4" aria-hidden="true" />
                Undang
              </Button>
            ) : null}
          </>
        }
      />

      {isArchived ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/30 bg-warning/10 px-4 py-2.5 text-sm text-warning"
        >
          <span>{t("Ruang diarsipkan.")}</span>
          {isOwner ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-lg border-line bg-surface text-xs"
              onClick={() => void runAction(() => archiveWorkspace(workspaceId, false))}
            >
              <ArchiveRestore className="size-4" aria-hidden="true" />
              Aktifkan kembali
            </Button>
          ) : null}
        </div>
      ) : null}

      <SegmentedControl
        ariaLabel="Bagian ruang bersama"
        value={tab}
        onChange={setTab}
        options={[
          { value: "summary", label: "Ringkasan" },
          { value: "transactions", label: "Transaksi" },
          { value: "wallets", label: "Dompet" },
          { value: "members", label: "Anggota" },
          { value: "settings", label: "Pengaturan" },
        ]}
      />

      {tab === "summary" ? (
        <div className="space-y-5">
          <section aria-label={t("Ringkasan ruang")} className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <KpiCard
              featured
              label={t("Total Saldo Bersama")}
              value={<Money value={totalBalance} />}
              sublabel="Terpisah dari kekayaan bersih pribadi"
            />
            <KpiCard label={`Pemasukan ${periodLabel}`} value={<Money value={summary.income} />} />
            <KpiCard label={`Pengeluaran ${periodLabel}`} value={<Money value={summary.expense} />} />
            <KpiCard
              className="col-span-2 sm:col-span-1"
              label={`Selisih ${periodLabel}`}
              value={<Money value={summary.net} signed />}
              sublabel={`${summary.transaction_count} transaksi disetujui`}
            />
          </section>

          {pendingTransactions.length > 0 ? (
            <section className="card-panel p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold tracking-tight text-ink">
                    Menunggu persetujuan ({pendingTransactions.length})
                  </h2>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-xl border-line"
                  onClick={() => setTab("transactions")}
                >
                  Lihat semua
                </Button>
              </div>
              <ul className="divide-y divide-line">{pendingTransactions.slice(0, 5).map((tx) => renderTransactionRow(tx, true))}</ul>
            </section>
          ) : null}

          <section className="card-panel p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-semibold tracking-tight text-ink">Kontribusi · {periodLabel}</h2>
            <ul className="divide-y divide-line">
              {contributions.map((member) => (
                <li key={member.user_id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold text-ink">
                      {initialsOf(member.display_name)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">
                        {member.display_name}
                        {member.user_id === store.profile.id ? " (Anda)" : ""}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {WORKSPACE_ROLE_LABELS[member.role]} · {member.count} transaksi
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs sm:justify-end">
                    <span className="text-muted-foreground">
                      Masuk <Money value={member.income} className="font-medium text-primary" />
                    </span>
                    <span className="text-muted-foreground">
                      Keluar <Money value={member.expense} className="font-medium text-danger" />
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <p className="text-xs text-muted-foreground">
            Saldo dompet bersama tidak masuk ke kekayaan bersih pribadi. Transfer antardompet tidak dihitung sebagai
            pemasukan atau pengeluaran.
          </p>
        </div>
      ) : null}

      {tab === "transactions" ? (
        <section className="card-panel p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Transaksi")}</h2>
              <p className="text-xs text-muted-foreground">
                {transactions.length} transaksi tercatat. {pendingTransactions.length} menunggu persetujuan.
              </p>
            </div>
            {canRecord ? (
              <Button
                type="button"
                size="sm"
                className="h-9 rounded-xl"
                onClick={() => setTxDialog({ editing: null, type: "expense" })}
              >
                <Plus className="size-4" aria-hidden="true" />
                Tambah
              </Button>
            ) : !canWrite ? (
              <StatusBadge tone="neutral">{t("Hanya lihat")}</StatusBadge>
            ) : null}
          </div>
          {transactions.length === 0 ? (
            <EmptyState
              title={t("Belum ada transaksi")}
              description={canRecord ? undefined : "Belum ada transaksi."}
              action={
                canRecord ? (
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-xl"
                    onClick={() => setTxDialog({ editing: null, type: "expense" })}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Catat transaksi
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="divide-y divide-line">{transactions.map((tx) => renderTransactionRow(tx))}</ul>
          )}
        </section>
      ) : null}

      {tab === "wallets" ? (
        <div className="space-y-5">
          <section className="card-panel p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Dompet")}</h2>
                <p className="tabular text-xs text-muted-foreground">
                  Total <Money value={totalBalance} className="font-semibold text-ink" />
                </p>
              </div>
              {canManage && !isArchived ? (
                <Button
                  type="button"
                  size="sm"
                  className="h-9 rounded-xl"
                  onClick={() => setWalletDialog({ editing: null })}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Tambah dompet
                </Button>
              ) : null}
            </div>
            {activeWallets.length === 0 ? (
              <EmptyState
                icon={<Wallet className="size-5" aria-hidden="true" />}
                title={t("Belum ada dompet aktif")}
                description={canManage ? undefined : "Belum ada dompet."}
              />
            ) : (
              <ul className="divide-y divide-line">
                {activeWallets.map((wallet) => (
                  <li key={wallet.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <IconBadge icon={<DynamicIcon name={wallet.icon} className="size-4" />} color={wallet.color} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-ink">{wallet.name}</p>
                          {wallet.is_default ? <StatusBadge tone="success">{t("Default")}</StatusBadge> : null}
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {WALLET_TYPE_LABELS[wallet.type]}
                          {wallet.institution ? ` · ${wallet.institution}` : ""}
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
                      {canManage && !isArchived ? (
                        <div className="flex items-center gap-1">
                          {!wallet.is_default ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-11 text-muted-foreground hover:text-warning sm:size-9"
                              aria-label={`Jadikan ${wallet.name} dompet default`}
                              title={t("Jadikan default")}
                              onClick={() => void runAction(() => setDefaultWorkspaceWallet(wallet.id))}
                            >
                              <Star className="size-4" aria-hidden="true" />
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                            aria-label={`Ubah dompet ${wallet.name}`}
                            title={t("Edit")}
                            onClick={() => setWalletDialog({ editing: wallet })}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                            aria-label={`Arsipkan dompet ${wallet.name}`}
                            title={t("Arsipkan")}
                            onClick={() => void runAction(() => archiveWorkspaceWallet(wallet.id, true))}
                          >
                            <Archive className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-11 text-muted-foreground hover:text-danger sm:size-9"
                            aria-label={`Hapus dompet ${wallet.name}`}
                            title={t("Hapus")}
                            onClick={() => setDeleteWallet(wallet)}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {archivedWallets.length > 0 ? (
            <section className="card-panel p-4 sm:p-5">
              <div className="mb-3 space-y-1">
                <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Arsip")}</h2>
                <p className="text-xs text-muted-foreground">
                  Tidak dihitung dalam total saldo dan tidak muncul di form transaksi baru.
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
                          <p className="truncate text-sm font-medium text-muted-foreground">{wallet.name}</p>
                          <StatusBadge tone="neutral">{t("Arsip")}</StatusBadge>
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {WALLET_TYPE_LABELS[wallet.type]}
                          {wallet.institution ? ` · ${wallet.institution}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 sm:justify-end">
                      <Money value={wallet.current_balance} className="text-sm font-semibold text-muted-foreground" />
                      {canManage && !isArchived ? (
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-11 text-muted-foreground hover:text-primary sm:size-9"
                            aria-label={`Aktifkan kembali dompet ${wallet.name}`}
                            title={t("Aktifkan kembali")}
                            onClick={() => void runAction(() => archiveWorkspaceWallet(wallet.id, false))}
                          >
                            <ArchiveRestore className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-11 text-muted-foreground hover:text-danger sm:size-9"
                            aria-label={`Hapus dompet ${wallet.name}`}
                            title={t("Hapus")}
                            onClick={() => setDeleteWallet(wallet)}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}

      {tab === "members" ? (
        <div className="space-y-5">
          <section className="card-panel p-4 sm:p-5">
            <div className="mb-3 space-y-1">
              <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Anggota")}</h2>
              <p className="text-xs text-muted-foreground">
                {members.length} anggota. Pemilik mengatur peran; admin dapat mengelola dompet, undangan, dan
                persetujuan transaksi.
              </p>
            </div>
            <ul className="divide-y divide-line">
              {members.map((member) => {
                const isSelf = member.user_id === store.profile.id;
                const canRemove =
                  !isSelf &&
                  !isArchived &&
                  (isOwner ? member.role !== "owner" : role === "admin" && (member.role === "member" || member.role === "viewer"));
                return (
                  <li key={member.user_id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold text-ink">
                        {initialsOf(member.display_name)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-ink">
                            {member.display_name}
                            {isSelf ? " (Anda)" : ""}
                          </p>
                          <StatusBadge tone={member.role === "owner" ? "success" : "neutral"}>
                            {WORKSPACE_ROLE_LABELS[member.role]}
                          </StatusBadge>
                        </div>
                        <p className="text-xs text-muted-foreground">Bergabung {formatDateID(member.joined_at)}</p>
                      </div>
                    </div>
                    {isOwner && member.role !== "owner" && !isArchived ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="sr-only" htmlFor={`member-role-${member.user_id}`}>
                          Peran {member.display_name}
                        </label>
                        <ModernSelect
                          id={`member-role-${member.user_id}`}
                          className="h-9 w-36 text-xs"
                          value={member.role}
                          ariaLabel={`Peran ${member.display_name}`}
                          onChange={(next) =>
                            void runAction(() =>
                              updateWorkspaceMemberRole(
                                workspaceId,
                                member.user_id,
                                next as "admin" | "member" | "viewer",
                              ),
                            )
                          }
                          options={[
                            { value: "admin", label: t("Admin") },
                            { value: "member", label: t("Anggota") },
                            { value: "viewer", label: t("Hanya lihat") },
                          ]}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-9 rounded-xl border-line text-xs"
                          onClick={() => setTransferTarget(member)}
                        >
                          <Shield className="size-3.5" aria-hidden="true" />
                          Jadikan pemilik
                        </Button>
                      </div>
                    ) : null}
                    {canRemove ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-11 shrink-0 text-muted-foreground hover:text-danger sm:size-9"
                        aria-label={`Keluarkan ${member.display_name} dari ruang`}
                        title={t("Keluarkan anggota")}
                        onClick={() => setRemoveMember(member)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>

          {!isOwner ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-ink">{t("Keluar dari ruang")}</p>
                <p className="text-xs text-muted-foreground">
                  Anda tidak akan bisa melihat transaksi ruang ini lagi sampai diundang kembali.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 rounded-xl border-danger/40 text-danger hover:bg-danger/10"
                onClick={() => setLeaveOpen(true)}
              >
                Keluar dari ruang
              </Button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Pemilik tidak dapat keluar sebelum memindahkan kepemilikan ke anggota lain.
            </p>
          )}
        </div>
      ) : null}

      {tab === "settings" ? (
        <div className="space-y-5">
          <section className="card-panel p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Info")}</h2>
                <p className="text-xs text-muted-foreground">
                  Nama, jenis ruang, dan aturan persetujuan transaksi anggota.
                </p>
              </div>
              {canManage && !isArchived ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-xl border-line"
                  onClick={() => setEditOpen(true)}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                  Ubah ruang
                </Button>
              ) : null}
            </div>
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div className="rounded-xl border border-line bg-surface-2/50 p-3">
                <dt className="text-xs text-muted-foreground">{t("Nama")}</dt>
                <dd className="mt-1 font-medium text-ink">{workspace.name}</dd>
              </div>
              <div className="rounded-xl border border-line bg-surface-2/50 p-3">
                <dt className="text-xs text-muted-foreground">{t("Jenis")}</dt>
                <dd className="mt-1 font-medium text-ink">{getWorkspaceKindLabel(workspace)}</dd>
              </div>
              <div className="rounded-xl border border-line bg-surface-2/50 p-3">
                <dt className="text-xs text-muted-foreground">{t("Persetujuan transaksi")}</dt>
                <dd className="mt-1 font-medium text-ink">
                  {workspace.require_approval ? "Perlu persetujuan" : "Langsung disetujui"}
                </dd>
              </div>
            </dl>
          </section>

          {canManage ? (
            <section className="card-panel p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Undangan")}</h2>
                  <p className="text-xs text-muted-foreground">
                    Bagikan link ke orang yang ingin diajak bergabung. Link hanya bisa dilihat saat dibuat.
                  </p>
                </div>
                {!isArchived ? (
                  <Button
                    type="button"
                    size="sm"
                    className="h-9 rounded-xl"
                    onClick={() => setInviteOpen(true)}
                  >
                    <Link2 className="size-4" aria-hidden="true" />
                    Buat link undangan
                  </Button>
                ) : null}
              </div>
              {invites.length === 0 ? (
                <EmptyState
                  title={t("Belum ada link undangan")}
                  description=""
                />
              ) : (
                <ul className="divide-y divide-line">
                  {invites.map((invite) => {
                    const status = inviteStatus(invite);
                    return (
                      <li key={invite.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium text-ink">
                              Peran {WORKSPACE_INVITE_ROLE_LABELS[invite.role]}
                            </p>
                            <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Berlaku sampai {formatDateTimeID(invite.expires_at)} · dipakai {invite.used_count}
                            {invite.max_uses !== null ? `/${invite.max_uses}` : " kali (tanpa batas)"} · dibuat{" "}
                            {formatDateID(invite.created_at)}
                          </p>
                        </div>
                        {!invite.revoked_at ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-9 shrink-0 rounded-xl border-line text-xs"
                            onClick={() => void runAction(() => revokeWorkspaceInvite(invite.id))}
                          >
                            Cabut link
                          </Button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ) : null}

          {isOwner ? (
            <section className="card-panel p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold tracking-tight text-ink">
                  {isArchived ? "Aktifkan ruang" : "Arsipkan ruang"}
                </h2>
                {isArchived ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-10 rounded-xl border-line"
                    onClick={() => void runAction(() => archiveWorkspace(workspaceId, false))}
                  >
                    <ArchiveRestore className="size-4" aria-hidden="true" />
                    Aktifkan kembali
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-10 rounded-xl border-danger/40 text-danger hover:bg-danger/10"
                    onClick={() => setArchiveOpen(true)}
                  >
                    <Archive className="size-4" aria-hidden="true" />
                    Arsipkan ruang
                  </Button>
                )}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {txDialog ? (
        <WorkspaceTransactionDialog
          key={txDialog.editing?.id ?? `new-${txDialog.type}`}
          workspaceId={workspaceId}
          editing={txDialog.editing}
          defaultType={txDialog.type}
          needsApproval={workspace.require_approval}
          onClose={() => setTxDialog(null)}
        />
      ) : null}

      {walletDialog ? (
        <WorkspaceWalletDialog
          key={walletDialog.editing?.id ?? "new-wallet"}
          workspaceId={workspaceId}
          editing={walletDialog.editing}
          onClose={() => setWalletDialog(null)}
        />
      ) : null}

      {editOpen ? <WorkspaceDialog editing={workspace} onClose={() => setEditOpen(false)} /> : null}

      {inviteOpen ? <WorkspaceInviteDialog workspaceId={workspaceId} onClose={() => setInviteOpen(false)} /> : null}

      <ConfirmDialog
        open={Boolean(deleteTx)}
        onOpenChange={(open) => !open && setDeleteTx(null)}
        title={t("Hapus transaksi bersama?")}
        description={
          deleteTx
            ? `Transaksi "${deleteTx.description}" akan dihapus permanen. Saldo dompet bersama dihitung ulang otomatis.`
            : ""
        }
        confirmLabel={t("Hapus transaksi")}
        onConfirm={() => {
          if (!deleteTx) return;
          const id = deleteTx.id;
          setDeleteTx(null);
          void runAction(() => deleteWorkspaceTransaction(id));
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteWallet)}
        onOpenChange={(open) => !open && setDeleteWallet(null)}
        title={t("Hapus dompet bersama?")}
        description={
          deleteWallet
            ? `Dompet "${deleteWallet.name}" akan dihapus permanen jika belum dipakai transaksi. Jika sudah dipakai, arsipkan dompet agar riwayat tetap utuh.`
            : ""
        }
        confirmLabel={t("Hapus dompet")}
        onConfirm={() => {
          if (!deleteWallet) return;
          const id = deleteWallet.id;
          setDeleteWallet(null);
          void runAction(() => deleteWorkspaceWallet(id));
        }}
      />

      <ConfirmDialog
        open={Boolean(removeMember)}
        onOpenChange={(open) => !open && setRemoveMember(null)}
        title={t("Keluarkan anggota?")}
        description={
          removeMember
            ? `${removeMember.display_name} akan kehilangan akses ke ruang ini. Transaksi yang pernah dicatat tetap tersimpan.`
            : ""
        }
        confirmLabel={t("Keluarkan")}
        onConfirm={() => {
          if (!removeMember) return;
          const userId = removeMember.user_id;
          setRemoveMember(null);
          void runAction(() => removeWorkspaceMember(workspaceId, userId));
        }}
      />

      <ConfirmDialog
        open={Boolean(transferTarget)}
        onOpenChange={(open) => !open && setTransferTarget(null)}
        title={t("Pindahkan kepemilikan ruang?")}
        description={
          transferTarget
            ? `${transferTarget.display_name} akan menjadi pemilik ruang. Anda tetap menjadi admin dan tidak bisa membatalkan ini sendiri.`
            : ""
        }
        confirmLabel={t("Pindahkan kepemilikan")}
        destructive={false}
        onConfirm={() => {
          if (!transferTarget) return;
          const userId = transferTarget.user_id;
          setTransferTarget(null);
          void runAction(() => transferWorkspaceOwnership(workspaceId, userId));
        }}
      />

      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title={t("Arsipkan ruang bersama?")}
        description={t("Ruang arsip hanya bisa dilihat.")}
        confirmLabel={t("Arsipkan ruang")}
        destructive={false}
        onConfirm={() => {
          setArchiveOpen(false);
          void runAction(() => archiveWorkspace(workspaceId, true));
        }}
      />

      <ConfirmDialog
        open={leaveOpen}
        onOpenChange={setLeaveOpen}
        title={t("Keluar dari ruang?")}
        description={t("Anda akan keluar dari ruang ini.")}
        confirmLabel={t("Keluar")}
        onConfirm={() => {
          setLeaveOpen(false);
          void runAction(() => removeWorkspaceMember(workspaceId, store.profile.id));
        }}
      />
    </div>
  );
}
