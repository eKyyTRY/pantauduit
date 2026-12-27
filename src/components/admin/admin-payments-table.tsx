"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, RefreshCw, RotateCcw, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, StatusBadge, type StatusTone } from "@/components/controls";
import { EmptyState } from "@/components/states";
import {
  adminMarkPaymentOrderPaidAction,
  adminRefundPaymentOrderAction,
  adminSyncPaymentOrderAction,
} from "@/app/actions/admin";
import type { AdminPaymentOrderRow } from "@/lib/admin/data";
import { PLAN_NAMES, type PlanCode } from "@/lib/entitlements";
import { formatDateTimeID, formatRupiah } from "@/lib/format";

const STATUS_TONE: Record<string, StatusTone> = {
  paid: "success",
  pending: "warning",
  failed: "danger",
  canceled: "neutral",
  expired: "neutral",
  refunded: "info",
};

const STATUS_LABEL: Record<string, string> = {
  paid: "Lunas",
  pending: "Menunggu",
  failed: "Gagal",
  canceled: "Dibatalkan",
  expired: "Kedaluwarsa",
  refunded: "Refund",
};

const FILTERS = [
  { value: "all", label: "Semua" },
  { value: "pending", label: "Menunggu" },
  { value: "paid", label: "Lunas" },
  { value: "failed", label: "Gagal" },
  { value: "refunded", label: "Refund" },
] as const;

export function AdminPaymentsTable({ rows, canManage }: { rows: AdminPaymentOrderRow[]; canManage: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("all");
  const [busyOrder, setBusyOrder] = useState<string | null>(null);
  const [markTarget, setMarkTarget] = useState<AdminPaymentOrderRow | null>(null);
  const [reason, setReason] = useState("");
  const [markBusy, setMarkBusy] = useState(false);
  const [refundTarget, setRefundTarget] = useState<AdminPaymentOrderRow | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [refundBusy, setRefundBusy] = useState(false);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter !== "all" && row.status !== filter) return false;
      if (!term) return true;
      return (
        row.merchantOrderId.toLowerCase().includes(term) ||
        row.email.toLowerCase().includes(term) ||
        (row.voucherCode ?? "").toLowerCase().includes(term)
      );
    });
  }, [filter, query, rows]);

  async function handleSync(row: AdminPaymentOrderRow) {
    setBusyOrder(row.merchantOrderId);
    const result = await adminSyncPaymentOrderAction({ merchantOrderId: row.merchantOrderId });
    setBusyOrder(null);
    if (result.ok) {
      toast.success(result.message ?? "Status pesanan diperbarui.");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  function openMarkPaid(row: AdminPaymentOrderRow) {
    setMarkTarget(row);
    setReason("");
  }

  async function handleRefund() {
    if (!refundTarget || refundBusy) return;
    if (refundReason.trim().length < 5) {
      toast.error("Alasan refund minimal 5 karakter.");
      return;
    }
    setRefundBusy(true);
    const result = await adminRefundPaymentOrderAction({
      merchantOrderId: refundTarget.merchantOrderId,
      reason: refundReason,
    });
    setRefundBusy(false);
    if (result.ok) {
      toast.success(result.message ?? "Pesanan di-refund.");
      setRefundTarget(null);
      setRefundReason("");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  async function handleMarkPaid() {
    if (!markTarget || markBusy) return;
    if (reason.trim().length < 3) {
      toast.error("Alasan minimal 3 karakter.");
      return;
    }
    setMarkBusy(true);
    const result = await adminMarkPaymentOrderPaidAction({
      merchantOrderId: markTarget.merchantOrderId,
      reason,
    });
    setMarkBusy(false);
    if (result.ok) {
      toast.success(result.message ?? "Pesanan ditandai lunas.");
      setMarkTarget(null);
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari nomor pesanan, email, voucher"
            aria-label="Cari pesanan"
            className="h-11 border-line bg-surface-2 pl-9 text-sm sm:h-10"
          />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter status pesanan">
          {FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={filter === item.value}
              onClick={() => setFilter(item.value)}
              className={
                filter === item.value
                  ? "inline-flex min-h-11 items-center rounded-full border border-primary/40 bg-primary/15 px-3.5 text-xs font-semibold text-primary sm:min-h-9"
                  : "inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-3.5 text-xs font-medium text-muted-foreground transition-colors hover:text-ink sm:min-h-9"
              }
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="Pesanan tidak ditemukan" description="Coba ubah filter atau kata kunci pencarian." />
      ) : (
        <div className="card-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-xs">
              <thead className="border-b border-line bg-surface-2/60 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Pesanan</th>
                  <th className="px-4 py-3 font-medium">Pengguna</th>
                  <th className="px-4 py-3 font-medium">Paket</th>
                  <th className="px-4 py-3 font-medium">Nominal</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((row) => (
                  <tr key={row.id} className="align-top">
                    <td className="px-4 py-3">
                      <p className="max-w-[220px] truncate font-semibold text-ink" title={row.merchantOrderId}>
                        {row.merchantOrderId}
                      </p>
                      <p className="mt-0.5 text-muted-foreground">{formatDateTimeID(row.createdAt)}</p>
                      {row.paidAt ? (
                        <p className="mt-0.5 text-muted-foreground">Lunas {formatDateTimeID(row.paidAt)}</p>
                      ) : null}
                      {row.refundedAt ? (
                        <p className="mt-0.5 max-w-[220px] truncate text-muted-foreground" title={row.refundReason ?? ""}>
                          Refund {formatDateTimeID(row.refundedAt)}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <p className="max-w-[200px] truncate text-ink" title={row.email}>
                        {row.email}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{PLAN_NAMES[row.planCode as PlanCode] ?? row.planCode}</p>
                      <p className="mt-0.5 text-muted-foreground">
                        {row.planCode === "catat"
                          ? "Sekali bayar"
                          : row.billingCycle === "yearly"
                            ? "Tahunan"
                            : "Bulanan"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="tabular font-semibold text-ink">{formatRupiah(row.amount)}</p>
                      {row.discountAmount > 0 ? (
                        <p className="tabular mt-0.5 text-muted-foreground">
                          Diskon {formatRupiah(row.discountAmount)}
                          {row.voucherCode ? ` · ${row.voucherCode}` : ""}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge tone={STATUS_TONE[row.status] ?? "neutral"}>
                        {STATUS_LABEL[row.status] ?? row.status}
                      </StatusBadge>
                      {row.resultCode ? (
                        <p className="mt-1 text-muted-foreground">Kode {row.resultCode}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      {!canManage ? (
                        <span className="block text-right text-muted-foreground">—</span>
                      ) : (
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {row.status === "pending" ? (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={busyOrder === row.merchantOrderId}
                                onClick={() => void handleSync(row)}
                              >
                                <RefreshCw
                                  className={`size-3.5${busyOrder === row.merchantOrderId ? " animate-spin" : ""}`}
                                  aria-hidden="true"
                                />
                                Sinkron Duitku
                              </Button>
                              <Button variant="outline" size="sm" onClick={() => openMarkPaid(row)}>
                                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                                Tandai lunas
                              </Button>
                            </>
                          ) : row.status === "paid" ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setRefundTarget(row);
                                setRefundReason("");
                              }}
                            >
                              <RotateCcw className="size-3.5" aria-hidden="true" />
                              Refund
                            </Button>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Dialog
        open={Boolean(refundTarget)}
        onOpenChange={(open) => {
          if (!open && !refundBusy) setRefundTarget(null);
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:max-w-md sm:p-5">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">Refund pesanan?</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Pesanan {refundTarget?.merchantOrderId} milik {refundTarget?.email} akan ditandai refund dan langganan
              pengguna dikembalikan ke paket Gratis. Tindakan ini tercatat di audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="Alasan refund" htmlFor="admin-refund-reason" hint="Minimal 5 karakter.">
              <textarea
                id="admin-refund-reason"
                className="field-base min-h-20 resize-y"
                value={refundReason}
                onChange={(event) => setRefundReason(event.target.value)}
                placeholder="Contoh: refund disetujui lewat dashboard Duitku."
                maxLength={300}
                disabled={refundBusy}
              />
            </Field>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setRefundTarget(null)} disabled={refundBusy}>
                Batal
              </Button>
              <Button variant="destructive" size="sm" onClick={() => void handleRefund()} disabled={refundBusy}>
                {refundBusy ? "Memproses..." : "Refund pesanan"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(markTarget)}
        onOpenChange={(open) => {
          if (!open && !markBusy) setMarkTarget(null);
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:max-w-md sm:p-5">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">Tandai pesanan lunas?</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Pesanan {markTarget?.merchantOrderId} milik {markTarget?.email} akan diaktifkan manual dan tercatat
              di audit log. Gunakan hanya untuk kasus darurat setelah pembayaran terverifikasi.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="Alasan" htmlFor="admin-mark-paid-reason" hint="Contoh: pembayaran terverifikasi di dashboard Duitku.">
              <textarea
                id="admin-mark-paid-reason"
                className="field-base min-h-20 resize-y"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Tulis alasan singkat"
                maxLength={200}
                disabled={markBusy}
              />
            </Field>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setMarkTarget(null)} disabled={markBusy}>
                Batal
              </Button>
              <Button size="sm" onClick={() => void handleMarkPaid()} disabled={markBusy}>
                {markBusy ? "Memproses..." : "Tandai lunas"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
