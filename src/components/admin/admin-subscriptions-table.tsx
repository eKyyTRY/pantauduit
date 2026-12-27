"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, CircleX, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, Field, StatusBadge, type StatusTone } from "@/components/controls";
import { EmptyState } from "@/components/states";
import {
  adminBulkExtendSubscriptionsAction,
  adminExtendSubscriptionAction,
  adminRevokeSubscriptionAction,
  adminSetSubscriptionPlanAction,
} from "@/app/actions/admin";
import type { AdminSubscriptionRow } from "@/lib/admin/data";
import { PLAN_NAMES, type PlanCode } from "@/lib/entitlements";
import { formatDateID } from "@/lib/format";

const STATUS_TONE: Record<string, StatusTone> = {
  active: "success",
  canceled: "warning",
  expired: "neutral",
};

const STATUS_LABEL: Record<string, string> = {
  active: "Aktif",
  canceled: "Dibatalkan",
  expired: "Kedaluwarsa",
};

export function AdminSubscriptionsTable({
  rows,
  canManage,
}: {
  rows: AdminSubscriptionRow[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AdminSubscriptionRow | null>(null);
  const [editTarget, setEditTarget] = useState<AdminSubscriptionRow | null>(null);
  const [editPlan, setEditPlan] = useState<"catat" | "pantau" | "bareng">("pantau");
  const [editCycle, setEditCycle] = useState<"monthly" | "yearly">("monthly");
  const [editBusy, setEditBusy] = useState(false);

  async function handleExtend(row: AdminSubscriptionRow) {
    setBusyId(row.userId);
    const result = await adminExtendSubscriptionAction({ userId: row.userId });
    setBusyId(null);
    if (result.ok) {
      toast.success(result.message ?? "Langganan diperpanjang.");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  async function handleRevoke() {
    if (!revokeTarget) return;
    const target = revokeTarget;
    setRevokeTarget(null);
    setBusyId(target.userId);
    const result = await adminRevokeSubscriptionAction({ userId: target.userId });
    setBusyId(null);
    if (result.ok) {
      toast.success(result.message ?? "Langganan dicabut.");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  function openEdit(row: AdminSubscriptionRow) {
    setEditTarget(row);
    setEditPlan(
      row.planCode === "catat" || row.planCode === "bareng" ? row.planCode : "pantau",
    );
    setEditCycle(row.billingCycle === "yearly" ? "yearly" : "monthly");
  }

  async function handleSavePlan() {
    if (!editTarget || editBusy) return;
    setEditBusy(true);
    const result = await adminSetSubscriptionPlanAction({
      userId: editTarget.userId,
      planCode: editPlan,
      billingCycle: editCycle,
    });
    setEditBusy(false);
    if (result.ok) {
      toast.success(result.message ?? "Paket diperbarui.");
      setEditTarget(null);
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  function toggleSelected(userId: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  }

  function selectExpiringSoon() {
    const limit = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const ids = rows
      .filter(
        (row) =>
          row.planCode !== "free" &&
          row.planCode !== "catat" &&
          row.currentPeriodEnd !== null &&
          new Date(row.currentPeriodEnd).getTime() <= limit,
      )
      .map((row) => row.userId);
    setSelectedIds(new Set(ids));
    if (ids.length === 0) toast.info("Tidak ada langganan yang berakhir dalam 7 hari.");
  }

  async function handleBulkExtend() {
    if (bulkBusy || selectedIds.size === 0) return;
    setBulkBusy(true);
    const result = await adminBulkExtendSubscriptionsAction({ userIds: Array.from(selectedIds) });
    setBulkBusy(false);
    if (result.ok) {
      toast.success(result.message ?? "Langganan diperpanjang.");
      setSelectedIds(new Set());
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  if (rows.length === 0) {
    return <EmptyState title="Belum ada langganan" description="Langganan pengguna akan muncul di sini." />;
  }

  return (
    <>
      {canManage ? (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={selectExpiringSoon}>
            Pilih yang berakhir ≤7 hari
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSelectedIds(new Set())}
            disabled={selectedIds.size === 0 || bulkBusy}
          >
            Kosongkan pilihan
          </Button>
          <Button size="sm" onClick={() => void handleBulkExtend()} disabled={selectedIds.size === 0 || bulkBusy}>
            <CalendarPlus className="size-3.5" aria-hidden="true" />
            {bulkBusy ? "Memproses..." : `Perpanjang terpilih (${selectedIds.size})`}
          </Button>
        </div>
      ) : null}
      <div className="card-panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b border-line bg-surface-2/60 text-muted-foreground">
              <tr>
                {canManage ? <th className="w-10 px-4 py-3 font-medium">Pilih</th> : null}
                <th className="px-4 py-3 font-medium">Pengguna</th>
                <th className="px-4 py-3 font-medium">Paket</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Aktif sampai</th>
                <th className="px-4 py-3 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr key={row.userId} className="align-top">
                  {canManage ? (
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Pilih langganan ${row.email}`}
                        checked={selectedIds.has(row.userId)}
                        disabled={row.planCode === "free"}
                        onChange={() => toggleSelected(row.userId)}
                        className="size-4 accent-primary"
                      />
                    </td>
                  ) : null}
                  <td className="px-4 py-3">
                    <p className="max-w-[220px] truncate font-semibold text-ink" title={row.fullName}>
                      {row.fullName}
                    </p>
                    <p className="mt-0.5 max-w-[220px] truncate text-muted-foreground" title={row.email}>
                      {row.email}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-ink">{PLAN_NAMES[row.planCode as PlanCode] ?? row.planCode}</p>
                    <p className="mt-0.5 text-muted-foreground">
                      {row.planCode === "catat"
                        ? "Sekali bayar (selamanya)"
                        : row.billingCycle === "yearly"
                          ? "Tahunan"
                          : row.billingCycle === "monthly"
                            ? "Bulanan"
                            : "—"}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={STATUS_TONE[row.status] ?? "neutral"}>
                      {STATUS_LABEL[row.status] ?? row.status}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {row.planCode === "catat"
                      ? "Selamanya"
                      : row.currentPeriodEnd
                        ? formatDateID(row.currentPeriodEnd)
                        : "—"}
                    {row.lastOrderId ? (
                      <p className="mt-0.5 max-w-[180px] truncate text-muted-foreground/80" title={row.lastOrderId}>
                        {row.lastOrderId}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    {canManage ? (
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyId === row.userId || row.planCode === "free" || row.planCode === "catat"}
                          onClick={() => void handleExtend(row)}
                        >
                          <CalendarPlus className="size-3.5" aria-hidden="true" />
                          Perpanjang
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => openEdit(row)}>
                          <RefreshCw className="size-3.5" aria-hidden="true" />
                          Ubah paket
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={busyId === row.userId || row.planCode === "free"}
                          onClick={() => setRevokeTarget(row)}
                        >
                          <CircleX className="size-3.5" aria-hidden="true" />
                          Cabut
                        </Button>
                      </div>
                    ) : (
                      <span className="block text-right text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        title="Cabut langganan?"
        description={`Paket ${revokeTarget?.email ?? ""} akan dikembalikan ke Gratis dan fitur berbayar langsung terkunci.`}
        confirmLabel="Cabut langganan"
        onConfirm={() => {
          void handleRevoke();
        }}
      />

      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open && !editBusy) setEditTarget(null);
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:max-w-md sm:p-5">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">Ubah paket langganan</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {editTarget?.email}. Periode baru dihitung mulai sekarang dan tercatat di audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="Paket" htmlFor="admin-edit-plan">
              <select
                id="admin-edit-plan"
                className="field-base"
                value={editPlan}
                onChange={(event) => setEditPlan(event.target.value as "catat" | "pantau" | "bareng")}
                disabled={editBusy}
              >
                <option value="catat">Catat</option>
                <option value="pantau">Pantau</option>
                <option value="bareng">Bareng</option>
              </select>
            </Field>
            <Field label="Siklus" htmlFor="admin-edit-cycle">
              {editPlan === "catat" ? (
                <input
                  id="admin-edit-cycle"
                  className="field-base"
                  value="Sekali bayar (selamanya)"
                  readOnly
                  disabled
                />
              ) : (
                <select
                  id="admin-edit-cycle"
                  className="field-base"
                  value={editCycle}
                  onChange={(event) => setEditCycle(event.target.value as "monthly" | "yearly")}
                  disabled={editBusy}
                >
                  <option value="monthly">Bulanan (1 bulan)</option>
                  <option value="yearly">Tahunan (12 bulan)</option>
                </select>
              )}
            </Field>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditTarget(null)} disabled={editBusy}>
                Batal
              </Button>
              <Button size="sm" onClick={() => void handleSavePlan()} disabled={editBusy}>
                {editBusy ? "Menyimpan..." : "Simpan paket"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
