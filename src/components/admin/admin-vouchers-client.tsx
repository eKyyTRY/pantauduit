"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Power, Tag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, StatusBadge } from "@/components/controls";
import { EmptyState } from "@/components/states";
import { adminSaveVoucherAction, adminToggleVoucherAction } from "@/app/actions/admin";
import type { AdminRedemptionRow, AdminUserOption, AdminVoucherRow } from "@/lib/admin/data";
import { PLAN_NAMES, type PlanCode } from "@/lib/entitlements";
import { formatDateTimeID, formatRupiah } from "@/lib/format";

const REDEMPTION_LABEL: Record<string, string> = {
  reserved: "Menunggu bayar",
  redeemed: "Terpakai",
  released: "Dilepas",
};

const REDEMPTION_TONE: Record<string, "success" | "warning" | "neutral"> = {
  reserved: "warning",
  redeemed: "success",
  released: "neutral",
};

interface VoucherFormState {
  id: string | null;
  code: string;
  description: string;
  discountType: "percent" | "fixed";
  discountValue: string;
  appliesToPlan: "" | "catat" | "pantau" | "bareng";
  appliesToCycle: "" | "monthly" | "yearly";
  maxUses: string;
  maxUsesPerUser: string;
  assignedUserId: string;
  validFrom: string;
  validUntil: string;
  isActive: boolean;
}

const EMPTY_FORM: VoucherFormState = {
  id: null,
  code: "",
  description: "",
  discountType: "percent",
  discountValue: "10",
  appliesToPlan: "",
  appliesToCycle: "",
  maxUses: "",
  maxUsesPerUser: "1",
  assignedUserId: "",
  validFrom: "",
  validUntil: "",
  isActive: true,
};

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function voucherScopeLabel(row: AdminVoucherRow): string {
  const plan = row.appliesToPlan ? (PLAN_NAMES[row.appliesToPlan as PlanCode] ?? row.appliesToPlan) : "Semua paket";
  const cycle =
    row.appliesToCycle === "yearly" ? "Tahunan" : row.appliesToCycle === "monthly" ? "Bulanan" : "Semua siklus";
  const base = `${plan} · ${cycle}`;
  return row.assignedUserEmail ? `${base} · Khusus ${row.assignedUserEmail}` : base;
}

function voucherValueLabel(row: AdminVoucherRow): string {
  if (row.discountType === "percent") return `${row.discountValue}%`;
  return formatRupiah(row.discountValue);
}

function voucherStatus(row: AdminVoucherRow): { label: string; tone: "success" | "neutral" | "danger" | "warning" } {
  if (!row.isActive) return { label: "Nonaktif", tone: "neutral" };
  const now = Date.now();
  if (row.validUntil && new Date(row.validUntil).getTime() < now) return { label: "Kedaluwarsa", tone: "danger" };
  if (row.validFrom && new Date(row.validFrom).getTime() > now) return { label: "Terjadwal", tone: "warning" };
  if (row.maxUses !== null && row.redeemedCount + row.reservedCount >= row.maxUses) {
    return { label: "Kuota habis", tone: "warning" };
  }
  return { label: "Aktif", tone: "success" };
}

export function AdminVouchersClient({
  vouchers,
  redemptions,
  users,
  canManage,
}: {
  vouchers: AdminVoucherRow[];
  redemptions: AdminRedemptionRow[];
  users: AdminUserOption[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<VoucherFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  function openCreate() {
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  }

  function openEdit(row: AdminVoucherRow) {
    setForm({
      id: row.id,
      code: row.code,
      description: row.description ?? "",
      discountType: row.discountType,
      discountValue: String(row.discountValue),
      appliesToPlan: (row.appliesToPlan as VoucherFormState["appliesToPlan"]) ?? "",
      appliesToCycle:
        row.appliesToPlan === "catat"
          ? ""
          : ((row.appliesToCycle as VoucherFormState["appliesToCycle"]) ?? ""),
      maxUses: row.maxUses === null ? "" : String(row.maxUses),
      maxUsesPerUser: String(row.maxUsesPerUser),
      assignedUserId: row.assignedUserId ?? "",
      validFrom: toLocalInput(row.validFrom),
      validUntil: toLocalInput(row.validUntil),
      isActive: row.isActive,
    });
    setDialogOpen(true);
  }

  async function handleSubmit() {
    if (saving) return;
    const discountValue = Number(form.discountValue);
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      toast.error("Nilai potongan harus lebih dari 0.");
      return;
    }
    const maxUses = form.maxUses.trim() === "" ? null : Number(form.maxUses);
    if (maxUses !== null && (!Number.isFinite(maxUses) || maxUses <= 0)) {
      toast.error("Kuota harus lebih dari 0 atau kosongkan untuk tanpa batas.");
      return;
    }
    const maxUsesPerUser = Number(form.maxUsesPerUser);
    if (!Number.isFinite(maxUsesPerUser) || maxUsesPerUser <= 0) {
      toast.error("Batas per pengguna harus lebih dari 0.");
      return;
    }
    let validFrom: string | null = null;
    let validUntil: string | null = null;
    if (form.validFrom) {
      const date = new Date(form.validFrom);
      if (Number.isNaN(date.getTime())) {
        toast.error("Tanggal mulai tidak valid.");
        return;
      }
      validFrom = date.toISOString();
    }
    if (form.validUntil) {
      const date = new Date(form.validUntil);
      if (Number.isNaN(date.getTime())) {
        toast.error("Tanggal berakhir tidak valid.");
        return;
      }
      validUntil = date.toISOString();
    }
    setSaving(true);
    const result = await adminSaveVoucherAction({
      id: form.id,
      code: form.code,
      description: form.description || null,
      discountType: form.discountType,
      discountValue: Math.round(discountValue),
      appliesToPlan: form.appliesToPlan,
      appliesToCycle: form.appliesToCycle,
      maxUses: maxUses === null ? null : Math.round(maxUses),
      maxUsesPerUser: Math.round(maxUsesPerUser),
      assignedUserId: form.assignedUserId || null,
      validFrom,
      validUntil,
      isActive: form.isActive,
    });
    setSaving(false);
    if (result.ok) {
      toast.success(result.message ?? "Voucher disimpan.");
      setDialogOpen(false);
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  async function handleToggle(row: AdminVoucherRow) {
    setBusyId(row.id);
    const result = await adminToggleVoucherAction({ id: row.id, isActive: !row.isActive });
    setBusyId(null);
    if (result.ok) {
      toast.success(result.message ?? "Status voucher diperbarui.");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Tag className="size-4 shrink-0 text-primary" aria-hidden="true" />
          {vouchers.length} voucher terdaftar
        </div>
        {canManage ? (
          <Button size="sm" onClick={openCreate} className="min-h-11 sm:min-h-0">
            <Plus className="size-4" aria-hidden="true" />
            Buat voucher
          </Button>
        ) : null}
      </div>

      {vouchers.length === 0 ? (
        <EmptyState
          icon={<Tag className="size-5" aria-hidden="true" />}
          title="Belum ada voucher"
          description="Buat kode voucher untuk memberi potongan atau paket gratis ke pengguna."
          action={
            canManage ? (
              <Button size="sm" onClick={openCreate}>
                <Plus className="size-4" aria-hidden="true" />
                Buat voucher
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="card-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead className="border-b border-line bg-surface-2/60 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Kode</th>
                  <th className="px-4 py-3 font-medium">Potongan</th>
                  <th className="px-4 py-3 font-medium">Berlaku untuk</th>
                  <th className="px-4 py-3 font-medium">Pemakaian</th>
                  <th className="px-4 py-3 font-medium">Masa berlaku</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {vouchers.map((row) => {
                  const status = voucherStatus(row);
                  return (
                    <tr key={row.id} className="align-top">
                      <td className="px-4 py-3">
                        <p className="font-semibold tracking-wide text-ink">{row.code}</p>
                        {row.description ? (
                          <p className="mt-0.5 max-w-[220px] truncate text-muted-foreground" title={row.description}>
                            {row.description}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-medium text-ink">{voucherValueLabel(row)}</td>
                      <td className="px-4 py-3 text-muted-foreground">{voucherScopeLabel(row)}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        <span className="tabular">
                          {row.redeemedCount + row.reservedCount}
                          {row.maxUses !== null ? ` / ${row.maxUses}` : " / ∞"}
                        </span>
                        <p className="mt-0.5">Maks {row.maxUsesPerUser}/pengguna</p>
                        <p className="mt-0.5">{row.uniqueUsers} pengguna unik</p>
                        {row.lastRedeemedAt ? (
                          <p className="mt-0.5">Terakhir {formatDateTimeID(row.lastRedeemedAt)}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {row.validFrom ? formatDateTimeID(row.validFrom) : "Sekarang"}
                        <br />
                        s/d {row.validUntil ? formatDateTimeID(row.validUntil) : "tanpa batas"}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                      </td>
                      <td className="px-4 py-3">
                        {canManage ? (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Button variant="outline" size="sm" onClick={() => openEdit(row)}>
                              <Pencil className="size-3.5" aria-hidden="true" />
                              Ubah
                            </Button>
                            <Button
                              variant={row.isActive ? "destructive" : "outline"}
                              size="sm"
                              disabled={busyId === row.id}
                              onClick={() => void handleToggle(row)}
                            >
                              <Power className="size-3.5" aria-hidden="true" />
                              {row.isActive ? "Nonaktifkan" : "Aktifkan"}
                            </Button>
                          </div>
                        ) : (
                          <span className="block text-right text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <section className="space-y-3" aria-labelledby="admin-redemptions-title">
        <h2 id="admin-redemptions-title" className="text-sm font-semibold text-ink">
          Riwayat pemakaian voucher
        </h2>
        {redemptions.length === 0 ? (
          <p className="text-xs text-muted-foreground">Belum ada voucher yang dipakai.</p>
        ) : (
          <div className="card-panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-line bg-surface-2/60 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Voucher</th>
                    <th className="px-4 py-3 font-medium">Pengguna</th>
                    <th className="px-4 py-3 font-medium">Pesanan</th>
                    <th className="px-4 py-3 font-medium">Potongan</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Waktu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {redemptions.map((row) => (
                    <tr key={row.id} className="align-top">
                      <td className="px-4 py-3 font-semibold text-ink">{row.voucherCode}</td>
                      <td className="px-4 py-3">
                        <p className="max-w-[200px] truncate text-ink" title={row.email}>
                          {row.email}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="max-w-[200px] truncate text-muted-foreground" title={row.orderId}>
                          {row.orderId}
                        </p>
                      </td>
                      <td className="tabular px-4 py-3 font-medium text-ink">{formatRupiah(row.discountAmount)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={REDEMPTION_TONE[row.status] ?? "neutral"}>
                          {REDEMPTION_LABEL[row.status] ?? row.status}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{formatDateTimeID(row.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!open && !saving) setDialogOpen(false);
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:max-w-lg sm:p-5">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">
              {form.id ? "Ubah voucher" : "Buat voucher"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Kode akan diubah ke huruf kapital dan divalidasi ulang di server saat checkout.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Kode voucher" htmlFor="voucher-code">
                <Input
                  id="voucher-code"
                  value={form.code}
                  onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value.toUpperCase() }))}
                  placeholder="HEMAT50"
                  maxLength={32}
                  disabled={saving}
                  className="h-11 border-line bg-surface-2 text-sm uppercase sm:h-10"
                />
              </Field>
              <Field label="Deskripsi (opsional)" htmlFor="voucher-description">
                <Input
                  id="voucher-description"
                  value={form.description}
                  onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                  placeholder="Promo akhir tahun"
                  maxLength={200}
                  disabled={saving}
                  className="h-11 border-line bg-surface-2 text-sm sm:h-10"
                />
              </Field>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Tipe potongan" htmlFor="voucher-type">
                <select
                  id="voucher-type"
                  className="field-base"
                  value={form.discountType}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      discountType: event.target.value as VoucherFormState["discountType"],
                    }))
                  }
                  disabled={saving}
                >
                  <option value="percent">Persen (%)</option>
                  <option value="fixed">Nominal (Rp)</option>
                </select>
              </Field>
              <Field
                label={form.discountType === "percent" ? "Nilai persen" : "Nominal rupiah"}
                htmlFor="voucher-value"
              >
                <Input
                  id="voucher-value"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={form.discountType === "percent" ? 100 : undefined}
                  value={form.discountValue}
                  onChange={(event) => setForm((prev) => ({ ...prev, discountValue: event.target.value }))}
                  disabled={saving}
                  className="h-11 border-line bg-surface-2 text-sm sm:h-10"
                />
              </Field>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Paket" htmlFor="voucher-plan">
                <select
                  id="voucher-plan"
                  className="field-base"
                  value={form.appliesToPlan}
                  onChange={(event) => {
                    const nextPlan = event.target.value as VoucherFormState["appliesToPlan"];
                    setForm((prev) => ({
                      ...prev,
                      appliesToPlan: nextPlan,
                      appliesToCycle: nextPlan === "catat" ? "" : prev.appliesToCycle,
                    }));
                  }}
                  disabled={saving}
                >
                  <option value="">Semua paket berbayar</option>
                  <option value="catat">Catat</option>
                  <option value="pantau">Pantau</option>
                  <option value="bareng">Bareng</option>
                </select>
              </Field>
              <Field label="Siklus" htmlFor="voucher-cycle">
                <select
                  id="voucher-cycle"
                  className="field-base"
                  value={form.appliesToCycle}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      appliesToCycle: event.target.value as VoucherFormState["appliesToCycle"],
                    }))
                  }
                  disabled={saving || form.appliesToPlan === "catat"}
                >
                  <option value="">Semua siklus</option>
                  <option value="monthly">Bulanan</option>
                  <option value="yearly">Tahunan</option>
                </select>
                {form.appliesToPlan === "catat" ? (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Paket Catat sekali bayar selamanya; voucher memakai semua siklus.
                  </p>
                ) : null}
              </Field>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Kuota total (kosong = tanpa batas)" htmlFor="voucher-max-uses">
                <Input
                  id="voucher-max-uses"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={form.maxUses}
                  onChange={(event) => setForm((prev) => ({ ...prev, maxUses: event.target.value }))}
                  placeholder="Tanpa batas"
                  disabled={saving}
                  className="h-11 border-line bg-surface-2 text-sm sm:h-10"
                />
              </Field>
              <Field label="Batas per pengguna" htmlFor="voucher-max-per-user">
                <Input
                  id="voucher-max-per-user"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={1000}
                  value={form.maxUsesPerUser}
                  onChange={(event) => setForm((prev) => ({ ...prev, maxUsesPerUser: event.target.value }))}
                  disabled={saving}
                  className="h-11 border-line bg-surface-2 text-sm sm:h-10"
                />
              </Field>
            </div>

            <Field label="Khusus pengguna (opsional)" htmlFor="voucher-assigned-user">
              <select
                id="voucher-assigned-user"
                className="field-base"
                value={form.assignedUserId}
                onChange={(event) => setForm((prev) => ({ ...prev, assignedUserId: event.target.value }))}
                disabled={saving}
              >
                <option value="">Semua pengguna</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.email}
                  </option>
                ))}
              </select>
            </Field>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Mulai berlaku (opsional)" htmlFor="voucher-valid-from">
                <Input
                  id="voucher-valid-from"
                  type="datetime-local"
                  value={form.validFrom}
                  onChange={(event) => setForm((prev) => ({ ...prev, validFrom: event.target.value }))}
                  disabled={saving}
                  className="h-11 border-line bg-surface-2 text-sm sm:h-10"
                />
              </Field>
              <Field label="Berakhir (opsional)" htmlFor="voucher-valid-until">
                <Input
                  id="voucher-valid-until"
                  type="datetime-local"
                  value={form.validUntil}
                  onChange={(event) => setForm((prev) => ({ ...prev, validUntil: event.target.value }))}
                  disabled={saving}
                  className="h-11 border-line bg-surface-2 text-sm sm:h-10"
                />
              </Field>
            </div>

            <label className="flex min-h-11 items-center gap-2.5 text-xs font-medium text-ink">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(event) => setForm((prev) => ({ ...prev, isActive: event.target.checked }))}
                disabled={saving}
                className="size-4 accent-[var(--primary)]"
              />
              Voucher aktif dan bisa dipakai
            </label>

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <Button variant="outline" size="sm" onClick={() => setDialogOpen(false)} disabled={saving}>
                Batal
              </Button>
              <Button size="sm" onClick={() => void handleSubmit()} disabled={saving}>
                {saving ? "Menyimpan..." : form.id ? "Simpan perubahan" : "Buat voucher"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
