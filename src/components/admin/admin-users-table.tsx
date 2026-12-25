"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, CheckCircle2, Eye, Search, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog, StatusBadge } from "@/components/controls";
import { EmptyState } from "@/components/states";
import { adminSetUserSuspendedAction } from "@/app/actions/admin";
import type { AdminUserRow } from "@/lib/admin/data";
import { ADMIN_PANEL_PATH } from "@/lib/admin/path";
import { PLAN_NAMES, type PlanCode } from "@/lib/entitlements";
import { formatDateID } from "@/lib/format";

const SUB_STATUS_LABEL: Record<string, string> = {
  active: "Aktif",
  canceled: "Dibatalkan",
  expired: "Kedaluwarsa",
  free: "Gratis",
};

export function AdminUsersTable({ users, canManage }: { users: AdminUserRow[]; canManage: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{ user: AdminUserRow; suspended: boolean } | null>(null);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return users;
    return users.filter(
      (user) => user.email.toLowerCase().includes(term) || user.fullName.toLowerCase().includes(term),
    );
  }, [query, users]);

  async function applySuspend() {
    if (!pendingAction) return;
    const { user, suspended } = pendingAction;
    setBusyId(user.id);
    const result = await adminSetUserSuspendedAction({ userId: user.id, suspended });
    setBusyId(null);
    setPendingAction(null);
    if (result.ok) {
      toast.success(result.message ?? "Status akun diperbarui.");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  return (
    <div className="space-y-4">
      <div className="relative max-w-sm">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Cari email atau nama"
          aria-label="Cari pengguna"
          className="h-11 border-line bg-surface-2 pl-9 text-sm sm:h-10"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Pengguna tidak ditemukan"
          description="Coba kata kunci lain atau kosongkan pencarian."
        />
      ) : (
        <div className="card-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-line bg-surface-2/60 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Pengguna</th>
                  <th className="px-4 py-3 font-medium">Paket</th>
                  <th className="px-4 py-3 font-medium">Verifikasi</th>
                  <th className="px-4 py-3 font-medium">Bergabung</th>
                  <th className="px-4 py-3 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((user) => (
                  <tr key={user.id} className="align-top">
                    <td className="px-4 py-3">
                      <p className="max-w-[240px] truncate font-semibold text-ink" title={user.fullName}>
                        {user.fullName}
                      </p>
                      <p className="mt-0.5 max-w-[240px] truncate text-muted-foreground" title={user.email}>
                        {user.email}
                      </p>
                      {user.suspended ? (
                        <StatusBadge tone="danger" className="mt-1.5">
                          Ditangguhkan
                        </StatusBadge>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">
                        {PLAN_NAMES[user.planCode as PlanCode] ?? user.planCode}
                      </p>
                      <p className="mt-0.5 text-muted-foreground">
                        {SUB_STATUS_LABEL[user.subscriptionStatus] ?? user.subscriptionStatus}
                        {user.periodEnd ? ` · s/d ${formatDateID(user.periodEnd)}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {user.emailVerified ? (
                        <StatusBadge tone="success">
                          <ShieldCheck className="size-3" aria-hidden="true" />
                          Terverifikasi
                        </StatusBadge>
                      ) : (
                        <StatusBadge tone="warning">Belum</StatusBadge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDateID(user.joinedAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          href={`${ADMIN_PANEL_PATH}/users/${user.id}`}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-2.5 text-xs font-medium text-ink transition-colors hover:border-primary/50"
                        >
                          <Eye className="size-3.5" aria-hidden="true" />
                          Detail
                        </Link>
                        {canManage ? (
                          <Button
                            variant={user.suspended ? "outline" : "destructive"}
                            size="sm"
                            disabled={busyId === user.id}
                            onClick={() => setPendingAction({ user, suspended: !user.suspended })}
                          >
                            {user.suspended ? (
                              <>
                                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                                Aktifkan
                              </>
                            ) : (
                              <>
                                <Ban className="size-3.5" aria-hidden="true" />
                                Tangguhkan
                              </>
                            )}
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null);
        }}
        title={pendingAction?.suspended ? "Tangguhkan akun?" : "Aktifkan akun kembali?"}
        description={
          pendingAction?.suspended
            ? `Pengguna ${pendingAction.user.email} tidak akan bisa masuk sampai akun diaktifkan kembali.`
            : `Pengguna ${pendingAction?.user.email ?? ""} akan bisa masuk kembali.`
        }
        confirmLabel={pendingAction?.suspended ? "Tangguhkan" : "Aktifkan"}
        destructive={Boolean(pendingAction?.suspended)}
        onConfirm={() => {
          void applySuspend();
        }}
      />
    </div>
  );
}
