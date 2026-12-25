"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, StatusBadge } from "@/components/controls";
import { Money } from "@/components/money";
import { EmptyState, PageSkeleton } from "@/components/states";
import { WorkspaceDialog } from "@/components/app/workspace-dialogs";
import { useStore } from "@/lib/store";
import { LockedFeaturePage, UpgradeNotice } from "@/components/plan-gate";
import { featureMessage } from "@/lib/entitlements";
import {
  getWorkspaceKindLabel,
  getWorkspaceMembers,
  getWorkspacePendingCount,
  getWorkspaceRole,
  getWorkspaceWalletTotal,
} from "@/lib/workspace";
import { WORKSPACE_ROLE_LABELS } from "@/lib/validation";
import { useI18n } from "@/lib/i18n";

export default function SharedPage() {
  const { store, ready, authMode, entitlements } = useStore();
  const { t } = useI18n();
  const [createOpen, setCreateOpen] = useState(false);

  const workspaces = useMemo(
    () =>
      store.workspaces
        .filter((workspace) => getWorkspaceRole(store, workspace.id, store.profile.id) !== null)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [store],
  );
  const active = workspaces.filter((workspace) => !workspace.is_archived);
  const archived = workspaces.filter((workspace) => workspace.is_archived);

  if (!ready) return <PageSkeleton />;

  const sharedMessage = featureMessage(entitlements, "Ruang Bersama");
  if (!entitlements.sharedSpace && workspaces.length === 0) {
    return (
      <div className="space-y-5">
        <PageHeader title="Ruang Bersama" description="Keuangan bersama keluarga atau tim." />
        <LockedFeaturePage
          title="Ruang Bersama terkunci"
          message={sharedMessage}
          entitlements={entitlements}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Ruang Bersama"
        description="Keuangan bersama keluarga atau tim."
        actions={
          authMode === "supabase" ? (
            <Button
              type="button"
              size="sm"
              className="h-10 rounded-xl px-3.5"
              disabled={!entitlements.sharedSpace}
              title={entitlements.sharedSpace ? undefined : sharedMessage}
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-4" aria-hidden="true" />
              {t("Buat Ruang")}
            </Button>
          ) : undefined
        }
      />

      {!entitlements.sharedSpace ? (
        <UpgradeNotice title="Buat ruang terkunci" message={sharedMessage} compact />
      ) : null}

      {authMode === "local" ? (
        <EmptyState
          icon={<Users className="size-5" aria-hidden="true" />}
          title="Perlu koneksi cloud"
          description="Ruang Bersama dipakai untuk berbagi dompet dan transaksi dengan keluarga atau tim. Aktifkan sinkronisasi akun untuk memakainya lintas perangkat."
          className="py-14"
        />
      ) : workspaces.length === 0 ? (
        <EmptyState
          icon={<Users className="size-5" aria-hidden="true" />}
          title="Belum ada ruang"
          action={
            <Button
              type="button"
              size="sm"
              className="rounded-xl"
              disabled={!entitlements.sharedSpace}
              title={entitlements.sharedSpace ? undefined : sharedMessage}
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-4" aria-hidden="true" />
              {t("Buat ruang")}
            </Button>
          }
          className="py-14"
        />
      ) : (
        <div className="space-y-5">
          {active.length > 0 ? (
            <section aria-label="Ruang aktif" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {active.map((workspace) => {
                const role = getWorkspaceRole(store, workspace.id, store.profile.id);
                const memberCount = getWorkspaceMembers(store, workspace.id).length;
                const pendingCount = getWorkspacePendingCount(store, workspace.id);
                return (
                  <Link
                    key={workspace.id}
                    href={`/shared/${workspace.id}`}
                    className="card-panel flex flex-col gap-4 p-4 transition-colors hover:border-primary/50 sm:p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <h2 className="truncate text-base font-semibold text-ink">{workspace.name}</h2>
                        <p className="text-xs text-muted-foreground">
                          {getWorkspaceKindLabel(workspace)} · {memberCount} {t("anggota")}
                        </p>
                      </div>
                      <StatusBadge tone={role === "owner" ? "success" : "neutral"}>
                        {t(role ? WORKSPACE_ROLE_LABELS[role] : "Anggota")}
                      </StatusBadge>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground">{t("Total saldo bersama")}</p>
                      <Money
                        value={getWorkspaceWalletTotal(store, workspace.id)}
                        className="text-xl font-bold text-ink"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {workspace.require_approval ? (
                        <StatusBadge tone="warning">{t("Perlu persetujuan")}</StatusBadge>
                      ) : null}
                      {pendingCount > 0 ? (
                        <StatusBadge tone="warning">{pendingCount} {t("menunggu")}</StatusBadge>
                      ) : null}
                      {workspace.is_archived ? <StatusBadge tone="neutral">{t("Arsip")}</StatusBadge> : null}
                    </div>
                  </Link>
                );
              })}
            </section>
          ) : null}

          {archived.length > 0 ? (
            <section className="card-panel p-4 sm:p-5">
              <h2 className="mb-3 text-sm font-semibold tracking-tight text-ink">{t("Arsip")}</h2>
              <ul className="divide-y divide-line">
                {archived.map((workspace) => (
                  <li key={workspace.id} className="flex items-center justify-between gap-3 py-3">
                    <Link
                      href={`/shared/${workspace.id}`}
                      className="min-w-0 text-sm font-medium text-muted-foreground hover:text-ink"
                    >
                      {workspace.name}
                    </Link>
                    <StatusBadge tone="neutral">{t("Arsip")}</StatusBadge>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}

      {createOpen ? <WorkspaceDialog editing={null} onClose={() => setCreateOpen(false)} /> : null}
    </div>
  );
}
