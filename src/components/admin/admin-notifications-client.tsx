"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, History, Pencil, Plus, Power, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, StatusBadge, type StatusTone } from "@/components/controls";
import { EmptyState } from "@/components/states";
import {
  adminDeleteNotificationTemplateAction,
  adminGetNotificationReadersAction,
  adminResendNotificationAction,
  adminSaveNotificationAction,
  adminSaveNotificationTemplateAction,
  adminToggleNotificationAction,
} from "@/app/actions/admin";
import type {
  AdminNotificationRow,
  AdminNotificationTemplateRow,
  AdminUserOption,
} from "@/lib/admin/data";
import { PLAN_NAMES, type PlanCode } from "@/lib/entitlements";
import { formatDateTimeID } from "@/lib/format";

const SEVERITY_LABEL: Record<string, string> = {
  info: "Info",
  success: "Sukses",
  warning: "Peringatan",
};

const SEVERITY_TONE: Record<string, StatusTone> = {
  info: "info",
  success: "success",
  warning: "warning",
};

interface NotificationFormState {
  id: string | null;
  title: string;
  body: string;
  severity: "info" | "success" | "warning";
  targetType: "all" | "plan" | "user";
  targetValue: string;
  href: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

const EMPTY_FORM: NotificationFormState = {
  id: null,
  title: "",
  body: "",
  severity: "info",
  targetType: "all",
  targetValue: "",
  href: "",
  startsAt: "",
  endsAt: "",
  isActive: true,
};

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function notificationStatus(row: AdminNotificationRow): { label: string; tone: StatusTone } {
  if (!row.isActive) return { label: "Nonaktif", tone: "neutral" };
  const now = Date.now();
  if (row.endsAt && new Date(row.endsAt).getTime() < now) return { label: "Kedaluwarsa", tone: "danger" };
  if (row.startsAt && new Date(row.startsAt).getTime() > now) return { label: "Terjadwal", tone: "warning" };
  return { label: "Aktif", tone: "success" };
}

export function AdminNotificationsClient({
  notifications,
  users,
  templates,
  canManage,
}: {
  notifications: AdminNotificationRow[];
  users: AdminUserOption[];
  templates: AdminNotificationTemplateRow[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<NotificationFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [templateId, setTemplateId] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [templateBusy, setTemplateBusy] = useState(false);
  const [readersTarget, setReadersTarget] = useState<AdminNotificationRow | null>(null);
  const [readers, setReaders] = useState<Array<{ email: string; readAt: string }>>([]);
  const [readersLoading, setReadersLoading] = useState(false);

  const emailById = useMemo(() => new Map(users.map((user) => [user.id, user.email])), [users]);

  function targetLabel(row: AdminNotificationRow): string {
    if (row.targetType === "plan") {
      return `Paket ${PLAN_NAMES[row.targetValue as PlanCode] ?? row.targetValue ?? "-"}`;
    }
    if (row.targetType === "user") {
      return emailById.get(row.targetValue ?? "") ?? row.targetValue ?? "-";
    }
    return "Semua pengguna";
  }

  function openCreate() {
    setForm(EMPTY_FORM);
    setTemplateId("");
    setTemplateName("");
    setDialogOpen(true);
  }

  function openEdit(row: AdminNotificationRow) {
    setTemplateId("");
    setTemplateName("");
    setForm({
      id: row.id,
      title: row.title,
      body: row.body,
      severity: row.severity,
      targetType: row.targetType,
      targetValue: row.targetValue ?? "",
      href: row.href ?? "",
      startsAt: toLocalInput(row.startsAt),
      endsAt: toLocalInput(row.endsAt),
      isActive: row.isActive,
    });
    setDialogOpen(true);
  }

  async function handleSubmit() {
    if (saving) return;
    if (!form.title.trim()) {
      toast.error("Judul notifikasi wajib diisi.");
      return;
    }
    if (!form.body.trim()) {
      toast.error("Isi notifikasi wajib diisi.");
      return;
    }
    if (form.targetType === "plan" && !form.targetValue) {
      toast.error("Pilih paket target.");
      return;
    }
    if (form.targetType === "user" && !form.targetValue) {
      toast.error("Pilih pengguna target.");
      return;
    }
    let startsAt: string | null = null;
    let endsAt: string | null = null;
    if (form.startsAt) {
      const date = new Date(form.startsAt);
      if (Number.isNaN(date.getTime())) {
        toast.error("Tanggal mulai tidak valid.");
        return;
      }
      startsAt = date.toISOString();
    }
    if (form.endsAt) {
      const date = new Date(form.endsAt);
      if (Number.isNaN(date.getTime())) {
        toast.error("Tanggal berakhir tidak valid.");
        return;
      }
      endsAt = date.toISOString();
    }
    setSaving(true);
    const result = await adminSaveNotificationAction({
      id: form.id,
      title: form.title,
      body: form.body,
      severity: form.severity,
      targetType: form.targetType,
      targetValue: form.targetType === "all" ? null : form.targetValue,
      href: form.href.trim() || null,
      startsAt,
      endsAt,
      isActive: form.isActive,
    });
    setSaving(false);
    if (result.ok) {
      toast.success(result.message ?? "Notifikasi disimpan.");
      setDialogOpen(false);
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  async function handleToggle(row: AdminNotificationRow) {
    setBusyId(row.id);
    const result = await adminToggleNotificationAction({ id: row.id, isActive: !row.isActive });
    setBusyId(null);
    if (result.ok) {
      toast.success(result.message ?? "Status notifikasi diperbarui.");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  async function handleResend(row: AdminNotificationRow) {
    setBusyId(row.id);
    const result = await adminResendNotificationAction({ id: row.id });
    setBusyId(null);
    if (result.ok) {
      toast.success(result.message ?? "Notifikasi dikirim ulang.");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  async function openReaders(row: AdminNotificationRow) {
    setReadersTarget(row);
    setReaders([]);
    setReadersLoading(true);
    const result = await adminGetNotificationReadersAction({ id: row.id });
    setReadersLoading(false);
    if (result.ok) {
      setReaders(result.readers);
    } else {
      toast.error(result.error);
    }
  }

  function applyTemplate(id: string) {
    setTemplateId(id);
    const template = templates.find((item) => item.id === id);
    if (!template) return;
    setForm((prev) => ({
      ...prev,
      title: template.title,
      body: template.body,
      severity: template.severity,
    }));
  }

  async function handleSaveTemplate() {
    if (templateBusy) return;
    if (!templateName.trim()) {
      toast.error("Nama template wajib diisi.");
      return;
    }
    if (!form.title.trim() || !form.body.trim()) {
      toast.error("Isi judul dan isi notifikasi sebelum menyimpan template.");
      return;
    }
    setTemplateBusy(true);
    const result = await adminSaveNotificationTemplateAction({
      name: templateName,
      title: form.title,
      body: form.body,
      severity: form.severity,
    });
    setTemplateBusy(false);
    if (result.ok) {
      toast.success(result.message ?? "Template disimpan.");
      setTemplateName("");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  async function handleDeleteTemplate() {
    if (!templateId || templateBusy) return;
    setTemplateBusy(true);
    const result = await adminDeleteNotificationTemplateAction({ id: templateId });
    setTemplateBusy(false);
    if (result.ok) {
      toast.success(result.message ?? "Template dihapus.");
      setTemplateId("");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Bell className="size-4 shrink-0 text-primary" aria-hidden="true" />
          {notifications.length} notifikasi terdaftar
        </div>
        {canManage ? (
          <Button size="sm" onClick={openCreate} className="min-h-11 sm:min-h-0">
            <Plus className="size-4" aria-hidden="true" />
            Buat notifikasi
          </Button>
        ) : null}
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          icon={<Bell className="size-5" aria-hidden="true" />}
          title="Belum ada notifikasi"
          description="Buat pengumuman yang akan muncul di lonceng notifikasi pengguna."
          action={
            canManage ? (
              <Button size="sm" onClick={openCreate}>
                <Plus className="size-4" aria-hidden="true" />
                Buat notifikasi
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="card-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="border-b border-line bg-surface-2/60 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Notifikasi</th>
                  <th className="px-4 py-3 font-medium">Target</th>
                  <th className="px-4 py-3 font-medium">Jenis</th>
                  <th className="px-4 py-3 font-medium">Masa berlaku</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Dibaca</th>
                  <th className="px-4 py-3 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {notifications.map((row) => {
                  const status = notificationStatus(row);
                  return (
                    <tr key={row.id} className="align-top">
                      <td className="px-4 py-3">
                        <p className="max-w-[260px] truncate font-semibold text-ink" title={row.title}>
                          {row.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 max-w-[320px] text-muted-foreground">{row.body}</p>
                        {row.href ? (
                          <p className="mt-0.5 max-w-[260px] truncate text-muted-foreground/80">{row.href}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <p className="max-w-[180px] truncate text-ink" title={targetLabel(row)}>
                          {targetLabel(row)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={SEVERITY_TONE[row.severity] ?? "info"}>
                          {SEVERITY_LABEL[row.severity] ?? row.severity}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {row.startsAt ? formatDateTimeID(row.startsAt) : "Langsung"}
                        <br />
                        s/d {row.endsAt ? formatDateTimeID(row.endsAt) : "tanpa batas"}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => void openReaders(row)}
                          className="tabular inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                        >
                          <History className="size-3.5" aria-hidden="true" />
                          {row.readCount}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        {canManage ? (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Button variant="outline" size="sm" onClick={() => openEdit(row)}>
                              <Pencil className="size-3.5" aria-hidden="true" />
                              Ubah
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busyId === row.id || row.readCount === 0}
                              onClick={() => void handleResend(row)}
                            >
                              <RotateCcw className="size-3.5" aria-hidden="true" />
                              Kirim ulang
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

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!open && !saving) setDialogOpen(false);
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:max-w-lg sm:p-5">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">
              {form.id ? "Ubah notifikasi" : "Buat notifikasi"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Notifikasi muncul di lonceng notifikasi aplikasi pengguna sesuai target dan masa berlaku.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5">
            <div className="space-y-2 rounded-xl border border-line bg-surface-2/50 p-3">
              <Field label="Pakai template" htmlFor="notification-template">
                <div className="flex flex-wrap gap-2">
                  <select
                    id="notification-template"
                    className="field-base min-w-0 flex-1"
                    value={templateId}
                    onChange={(event) => applyTemplate(event.target.value)}
                    disabled={saving || templateBusy}
                  >
                    <option value="">Tanpa template</option>
                    {templates.map((template) => (
                      <option key={template.id} value={template.id}>
                        {template.name}
                      </option>
                    ))}
                  </select>
                  {templateId ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleDeleteTemplate()}
                      disabled={templateBusy}
                    >
                      Hapus template
                    </Button>
                  ) : null}
                </div>
              </Field>
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1">
                  <Field label="Simpan isi saat ini sebagai template" htmlFor="notification-template-name">
                    <Input
                      id="notification-template-name"
                      value={templateName}
                      onChange={(event) => setTemplateName(event.target.value)}
                      placeholder="Nama template, mis. Promo tahunan"
                      maxLength={80}
                      disabled={saving || templateBusy}
                      className="h-10 border-line bg-surface text-sm"
                    />
                  </Field>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void handleSaveTemplate()}
                  disabled={saving || templateBusy || !templateName.trim()}
                >
                  <Save className="size-3.5" aria-hidden="true" />
                  Simpan template
                </Button>
              </div>
            </div>

            <Field label="Judul" htmlFor="notification-title">
              <Input
                id="notification-title"
                value={form.title}
                onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
                placeholder="Promo perpanjangan tahunan"
                maxLength={120}
                disabled={saving}
                className="h-11 border-line bg-surface-2 text-sm sm:h-10"
              />
            </Field>

            <Field label="Isi notifikasi" htmlFor="notification-body">
              <textarea
                id="notification-body"
                className="field-base min-h-24 resize-y"
                value={form.body}
                onChange={(event) => setForm((prev) => ({ ...prev, body: event.target.value }))}
                placeholder="Tulis pesan singkat untuk pengguna."
                maxLength={1000}
                disabled={saving}
              />
            </Field>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Jenis" htmlFor="notification-severity">
                <select
                  id="notification-severity"
                  className="field-base"
                  value={form.severity}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      severity: event.target.value as NotificationFormState["severity"],
                    }))
                  }
                  disabled={saving}
                >
                  <option value="info">Info</option>
                  <option value="success">Sukses</option>
                  <option value="warning">Peringatan</option>
                </select>
              </Field>
              <Field label="Target" htmlFor="notification-target-type">
                <select
                  id="notification-target-type"
                  className="field-base"
                  value={form.targetType}
                  onChange={(event) => {
                    const targetType = event.target.value as NotificationFormState["targetType"];
                    setForm((prev) => ({ ...prev, targetType, targetValue: "" }));
                  }}
                  disabled={saving}
                >
                  <option value="all">Semua pengguna</option>
                  <option value="plan">Pengguna paket tertentu</option>
                  <option value="user">Satu pengguna</option>
                </select>
              </Field>
            </div>

            {form.targetType === "plan" ? (
              <Field label="Paket target" htmlFor="notification-target-plan">
                <select
                  id="notification-target-plan"
                  className="field-base"
                  value={form.targetValue}
                  onChange={(event) => setForm((prev) => ({ ...prev, targetValue: event.target.value }))}
                  disabled={saving}
                >
                  <option value="">Pilih paket</option>
                  <option value="catat">Catat</option>
                  <option value="pantau">Pantau</option>
                  <option value="bareng">Bareng</option>
                </select>
              </Field>
            ) : null}

            {form.targetType === "user" ? (
              <Field label="Pengguna target" htmlFor="notification-target-user">
                <select
                  id="notification-target-user"
                  className="field-base"
                  value={form.targetValue}
                  onChange={(event) => setForm((prev) => ({ ...prev, targetValue: event.target.value }))}
                  disabled={saving}
                >
                  <option value="">Pilih pengguna</option>
                  {users.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.email}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}

            <Field label="Tautan (opsional)" htmlFor="notification-href" hint="Contoh: /pricing atau /settings?tab=subscription">
              <Input
                id="notification-href"
                value={form.href}
                onChange={(event) => setForm((prev) => ({ ...prev, href: event.target.value }))}
                placeholder="/pricing"
                maxLength={300}
                disabled={saving}
                className="h-11 border-line bg-surface-2 text-sm sm:h-10"
              />
            </Field>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Mulai tampil (opsional)" htmlFor="notification-starts-at">
                <Input
                  id="notification-starts-at"
                  type="datetime-local"
                  value={form.startsAt}
                  onChange={(event) => setForm((prev) => ({ ...prev, startsAt: event.target.value }))}
                  disabled={saving}
                  className="h-11 border-line bg-surface-2 text-sm sm:h-10"
                />
              </Field>
              <Field label="Berakhir (opsional)" htmlFor="notification-ends-at">
                <Input
                  id="notification-ends-at"
                  type="datetime-local"
                  value={form.endsAt}
                  onChange={(event) => setForm((prev) => ({ ...prev, endsAt: event.target.value }))}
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
              Notifikasi aktif
            </label>

            <div className="space-y-2 rounded-xl border border-line bg-surface-2/50 p-3" aria-label="Pratinjau notifikasi">
              <p className="text-xs font-medium text-muted-foreground">Pratinjau di lonceng pengguna</p>
              <div className="rounded-xl border border-line bg-surface p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">{form.title.trim() || "Judul notifikasi"}</span>
                  <StatusBadge tone={SEVERITY_TONE[form.severity] ?? "info"}>
                    {SEVERITY_LABEL[form.severity] ?? form.severity}
                  </StatusBadge>
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words text-xs text-muted-foreground">
                  {form.body.trim() || "Isi notifikasi akan tampil di sini."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <Button variant="outline" size="sm" onClick={() => setDialogOpen(false)} disabled={saving}>
                Batal
              </Button>
              <Button size="sm" onClick={() => void handleSubmit()} disabled={saving}>
                {saving ? "Menyimpan..." : form.id ? "Simpan perubahan" : "Buat notifikasi"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(readersTarget)}
        onOpenChange={(open) => {
          if (!open) setReadersTarget(null);
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:max-w-md sm:p-5">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">Riwayat baca</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {readersTarget?.title}. Menampilkan maksimal 200 pembaca terakhir.
            </DialogDescription>
          </DialogHeader>
          {readersLoading ? (
            <p className="text-xs text-muted-foreground">Memuat...</p>
          ) : readers.length === 0 ? (
            <p className="text-xs text-muted-foreground">Belum ada pengguna yang membaca notifikasi ini.</p>
          ) : (
            <ul className="max-h-80 divide-y divide-line overflow-y-auto text-xs">
              {readers.map((reader) => (
                <li key={`${reader.email}-${reader.readAt}`} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0 truncate text-ink" title={reader.email}>
                    {reader.email}
                  </span>
                  <span className="shrink-0 text-muted-foreground">{formatDateTimeID(reader.readAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
