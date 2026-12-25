"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BellRing, Check, Copy, Link2, Pencil, Plus, Send, Trash2, Unlink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog, Field, StatusBadge } from "@/components/controls";
import { ModernSelect } from "@/components/modern-select";
import { TimePicker } from "@/components/time-picker";
import { EmptyState, PageSkeleton } from "@/components/states";
import { Money } from "@/components/money";
import { useStore } from "@/lib/store";
import { UpgradeNotice } from "@/components/plan-gate";
import { featureMessage, hasCapacity, limitMessage } from "@/lib/entitlements";
import { getUpcomingReminders, reminderStatusLabel } from "@/lib/reminders";
import { formatDateID, formatDateTimeID, formatMoneyInput, parseAmount } from "@/lib/format";
import type { Reminder, ReminderRepeat } from "@/lib/types";
import { useI18n } from "@/lib/i18n";

const REPEAT_LABEL: Record<ReminderRepeat, string> = {
  none: "Sekali",
  daily: "Harian",
  monthly: "Bulanan",
  weekly: "Mingguan",
};

function leadLabel(days: number): string {
  return days === 0 ? "hari H" : `H-${days}`;
}

export function RemindersSettings() {
  const { t } = useI18n();
  const {
    store,
    ready,
    authMode,
    saveReminder,
    setReminderActive,
    deleteReminder,
    createTelegramLinkCode,
    getTelegramLinkCode,
    unlinkTelegram,
    entitlements,
  } = useStore();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Reminder | null>(null);
  const [title, setTitle] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [repeat, setRepeat] = useState<ReminderRepeat>("none");
  const [remindTime, setRemindTime] = useState("09:00");
  const [beforeInput, setBeforeInput] = useState("1");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Reminder | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const [checkingCode, setCheckingCode] = useState(true);
  const [linkInfo, setLinkInfo] = useState<{ code: string; deep_link: string; expires_at?: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [unlinkOpen, setUnlinkOpen] = useState(false);

  const upcoming = useMemo(() => getUpcomingReminders(store), [store]);
  const dueCount = upcoming.filter((item) => item.is_due).length;

  useEffect(() => {
    if (authMode === "local" || store.telegram_link || !entitlements.telegramAccess) return;
    let active = true;
    void (async () => {
      const result = await getTelegramLinkCode();
      if (!active) return;
      if (result.ok && result.code && result.deep_link) {
        const nextInfo = { code: result.code, deep_link: result.deep_link, expires_at: result.expires_at };
        setLinkInfo((prev) => prev ?? nextInfo);
      }
      setCheckingCode(false);
    })();
    return () => {
      active = false;
    };
  }, [authMode, store.telegram_link, entitlements.telegramAccess, getTelegramLinkCode]);

  if (!ready) return <PageSkeleton />;

  const reminderAtLimit = !hasCapacity(store.reminders.length, entitlements.maxReminders);
  const reminderLimitMessage = limitMessage(entitlements, "pengingat", entitlements.maxReminders);

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setAmountInput("");
    const today = new Date();
    setDueDate(
      `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`,
    );
    setRepeat("none");
    setRemindTime("09:00");
    setBeforeInput("1");
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (reminder: Reminder) => {
    setEditing(reminder);
    setTitle(reminder.title);
    setAmountInput(reminder.amount ? formatMoneyInput(String(reminder.amount)) : "");
    setDueDate(reminder.due_date);
    setRepeat(reminder.repeat);
    setRemindTime(reminder.remind_time ?? "09:00");
    setBeforeInput(String(reminder.remind_before_days));
    setFormError(null);
    setDialogOpen(true);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);
    if (!title.trim()) {
      setFormError("Nama pengingat wajib diisi.");
      return;
    }
    if (!dueDate) {
      setFormError("Tanggal jatuh tempo wajib diisi.");
      return;
    }
    let amount: number | null = null;
    if (amountInput.trim()) {
      amount = parseAmount(amountInput);
      if (!amount) {
        setFormError("Nominal tidak valid. Contoh: 350.000 atau 350rb.");
        return;
      }
    }
    const before = repeat === "daily" ? 0 : Number(beforeInput);
    if (!Number.isFinite(before) || before < 0 || before > 30) {
      setFormError("Hari pengingat harus 0 sampai 30.");
      return;
    }
    if (remindTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(remindTime)) {
      setFormError("Jam pengingat tidak valid.");
      return;
    }
    setSaving(true);
    const result = await saveReminder(
      {
        title,
        amount,
        due_date: dueDate,
        repeat,
        remind_time: remindTime || null,
        remind_before_days: Math.round(before),
      },
      editing?.id,
    );
    setSaving(false);
    if (!result.ok) {
      setFormError(result.error ?? "Pengingat gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Pengingat disimpan.");
    setDialogOpen(false);
  };

  const handleCreateLink = async () => {
    if (linkBusy) return;
    setLinkBusy(true);
    setCopied(false);
    const result = await createTelegramLinkCode();
    setLinkBusy(false);
    if (!result.ok || !result.code || !result.deep_link) {
      toast.error(result.error ?? "Kode penautan gagal dibuat.");
      return;
    }
    setLinkInfo({ code: result.code, deep_link: result.deep_link, expires_at: result.expires_at });
  };

  const copyCode = async () => {
    if (!linkInfo) return;
    try {
      await navigator.clipboard.writeText(linkInfo.code);
      setCopied(true);
      toast.success("Kode disalin.");
    } catch {
      toast.error("Gagal menyalin kode. Salin manual dari layar.");
    }
  };

  return (
    <div className="space-y-4">
      <section className="card-panel overflow-hidden">
        <div className="flex items-center justify-between gap-3 p-4">
          <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Pengingat dan Telegram")}</h2>
          {entitlements.maxReminders > 0 ? (
            <Button
              type="button"
              size="sm"
              className="h-9 rounded-lg px-3"
              disabled={reminderAtLimit}
              title={reminderAtLimit ? reminderLimitMessage : undefined}
              onClick={openCreate}
            >
              <Plus className="size-4" aria-hidden="true" />
              Tambah
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-blue/15 text-brand-blue">
              <Send className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-ink">{t("Telegram")}</h3>
              <p className="text-xs text-muted-foreground">/ringkasan · /saldo · /anggaran · /pengingat</p>
            </div>
          </div>
          {!entitlements.telegramAccess ? (
            <StatusBadge tone="neutral">{t("Terkunci")}</StatusBadge>
          ) : store.telegram_link ? (
            <StatusBadge tone="success">{t("Tertaut")}</StatusBadge>
          ) : (
            <StatusBadge tone="neutral">{t("Belum tertaut")}</StatusBadge>
          )}
        </div>

        <div className="border-t border-line px-4 py-3">
          {!entitlements.telegramAccess ? (
            <div className="space-y-2">
              <p className="text-xs leading-relaxed text-muted-foreground">
                {featureMessage(entitlements, "Bot Telegram")}
              </p>
              <Link
                href="/pricing"
                className="inline-flex min-h-11 items-center text-xs font-semibold text-primary hover:underline sm:min-h-0"
              >
                Lihat paket
              </Link>
            </div>
          ) : authMode === "local" ? (
            <p className="text-xs text-muted-foreground">{t("Perlu akun cloud.")}</p>
          ) : store.telegram_link ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5 text-xs text-muted-foreground">
                <p className="text-sm font-medium text-ink">
                  {store.telegram_link.username ? `@${store.telegram_link.username}` : "Chat Telegram tertaut"}
                </p>
                <p>Tertaut {formatDateTimeID(store.telegram_link.linked_at)}</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 rounded-xl border-line"
                onClick={() => setUnlinkOpen(true)}
              >
                <Unlink className="size-4" aria-hidden="true" />
                Putuskan tautan
              </Button>
            </div>
          ) : checkingCode ? (
            <p className="text-xs text-muted-foreground">{t("Memeriksa kode penautan...")}</p>
          ) : linkInfo ? (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Kirim <span className="font-medium text-ink">/start {linkInfo.code}</span> ke bot.
                {linkInfo.expires_at ? ` Berlaku sampai ${formatDateTimeID(linkInfo.expires_at)}.` : ""}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <code className="rounded-lg border border-line bg-surface px-3 py-2 text-sm font-semibold tracking-wider text-ink">
                  {linkInfo.code}
                </code>
                <Button type="button" variant="outline" size="sm" className="h-10 rounded-xl border-line" onClick={() => void copyCode()}>
                  {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                  {copied ? "Disalin" : "Salin kode"}
                </Button>
                <a
                  href={linkInfo.deep_link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-3.5 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
                >
                  <Link2 className="size-4" aria-hidden="true" />
                  Buka Telegram
                </a>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

              <Button
                type="button"
                size="sm"
                className="h-10 rounded-xl"
                disabled={linkBusy}
                onClick={() => void handleCreateLink()}
              >
                <Link2 className="size-4" aria-hidden="true" />
                {linkBusy ? "Membuat kode..." : "Buat kode penautan"}
              </Button>
            </div>
          )}
        </div>
      </section>

      {entitlements.maxReminders <= 0 ? (
        <UpgradeNotice
          title="Pengingat terkunci"
          message={featureMessage(entitlements, "pengingat")}
        />
      ) : (
        <>
          {reminderAtLimit ? <UpgradeNotice message={reminderLimitMessage} compact /> : null}

          <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Daftar")}</h2>
        <p className="tabular text-xs text-muted-foreground">
          {store.reminders.length} · {dueCount} jatuh tempo
        </p>
      </div>

      {store.reminders.length === 0 ? (
        <div className="card-panel">
          <EmptyState
            icon={<BellRing className="size-5" aria-hidden="true" />}
            title={t("Belum ada pengingat")}
            action={
              <Button
                type="button"
                size="sm"
                className="rounded-xl"
                disabled={reminderAtLimit}
                title={reminderAtLimit ? reminderLimitMessage : undefined}
                onClick={openCreate}
              >
                <Plus className="size-4" aria-hidden="true" />
                Tambah pengingat
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="card-panel divide-y divide-line overflow-hidden">
          {upcoming.map((item) => {
            const reminder = item.reminder;
            return (
              <li
                key={reminder.id}
                className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 ${reminder.is_active ? "" : "opacity-60"}`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-ink">{reminder.title}</p>
                    <StatusBadge tone={!reminder.is_active ? "neutral" : item.days_left < 0 ? "danger" : item.is_due ? "warning" : "neutral"}>
                      {reminder.is_active ? reminderStatusLabel(item.days_left) : "Nonaktif"}
                    </StatusBadge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatDateID(item.next_due)}
                    {reminder.remind_time ? ` ${reminder.remind_time}` : ""} · {REPEAT_LABEL[reminder.repeat]}
                    {reminder.repeat !== "daily" ? ` · diingatkan ${leadLabel(reminder.remind_before_days)}` : ""}
                    {reminder.amount ? (
                      <>
                        {" "}· <Money value={reminder.amount} className="font-medium text-ink" />
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="flex items-center justify-end gap-1">
                  <Switch
                    checked={reminder.is_active}
                    aria-label={reminder.is_active ? `Nonaktifkan pengingat ${reminder.title}` : `Aktifkan pengingat ${reminder.title}`}
                    onCheckedChange={(checked) => {
                      void (async () => {
                        const result = await setReminderActive(reminder.id, checked);
                        if (result.ok) toast.success(result.message ?? "Pengingat diperbarui.");
                        else toast.error(result.error ?? "Pengingat gagal diperbarui.");
                      })();
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                    aria-label={`Ubah pengingat ${reminder.title}`}
                    onClick={() => openEdit(reminder)}
                  >
                    <Pencil className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 text-muted-foreground hover:text-danger sm:size-9"
                    aria-label={`Hapus pengingat ${reminder.title}`}
                    onClick={() => setDeleteTarget(reminder)}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
        </>
      )}

      <Dialog open={dialogOpen} onOpenChange={(open) => !saving && setDialogOpen(open)}>
        <DialogContent className="w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] max-w-md rounded-2xl border border-line bg-surface p-4 sm:p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">
              {editing ? "Ubah pengingat" : "Tambah pengingat"}
            </DialogTitle>
            <DialogDescription className="sr-only">{t("Pengingat")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <Field label={t("Nama pengingat")} htmlFor="reminder-title">
              <Input
                id="reminder-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={t("Contoh: Bayar listrik")}
                className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("Jatuh tempo")} htmlFor="reminder-due">
                <Input
                  id="reminder-due"
                  type="date"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                  className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                />
              </Field>
              <Field label={t("Nominal (opsional)")} htmlFor="reminder-amount">
                <Input
                  id="reminder-amount"
                  inputMode="decimal"
                  value={amountInput}
                  onChange={(event) => setAmountInput(formatMoneyInput(event.target.value))}
                  placeholder="0"
                  className="h-11 rounded-xl border-line bg-surface-2 px-3 text-base text-ink sm:text-sm"
                />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("Pengulangan")} htmlFor="reminder-repeat">
                <ModernSelect
                  id="reminder-repeat"
                  className="h-11"
                  value={repeat}
                  ariaLabel={t("Pengulangan")}
                  onChange={(next) => {
                    const value = next as ReminderRepeat;
                    setRepeat(value);
                    if (value === "daily") setBeforeInput("0");
                  }}
                  options={[
                    { value: "none", label: t("Sekali") },
                    { value: "daily", label: t("Harian") },
                    { value: "weekly", label: t("Mingguan") },
                    { value: "monthly", label: t("Bulanan") },
                  ]}
                />
              </Field>
              <Field label={t("Jam pengingat (WIB)")} htmlFor="reminder-time">
                <TimePicker
                  id="reminder-time"
                  value={remindTime}
                  onChange={setRemindTime}
                  ariaLabel={t("Jam pengingat (WIB)")}
                />
              </Field>
            </div>
            {repeat !== "daily" ? (
              <Field label={t("Ingatkan sebelum (hari)")} htmlFor="reminder-before">
                <Input
                  id="reminder-before"
                  type="number"
                  min={0}
                  max={30}
                  value={beforeInput}
                  onChange={(event) => setBeforeInput(event.target.value)}
                  className="h-11 rounded-xl border-line bg-surface-2 px-3 text-base text-ink sm:text-sm"
                />
              </Field>
            ) : null}
            <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-2/60 p-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-blue/15 text-brand-blue">
                <Send className="size-3.5" aria-hidden="true" />
              </span>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {store.telegram_link
                  ? "Pengingat dikirim ke notifikasi aplikasi dan Telegram di jam yang dipilih."
                  : "Pengingat dikirim ke notifikasi aplikasi. Tautkan Telegram di atas agar ikut terkirim ke Telegram."}
              </p>
            </div>
            {formError ? (
              <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
                {formError}
              </p>
            ) : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-xl border-line"
                disabled={saving}
                onClick={() => setDialogOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" className="h-10 rounded-xl px-4" disabled={saving}>
                {saving ? "Menyimpan..." : editing ? "Simpan" : "Tambah"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t("Hapus pengingat?")}
        description={deleteTarget ? `Pengingat "${deleteTarget.title}" akan dihapus.` : ""}
        confirmLabel={t("Hapus")}
        onConfirm={() => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          setDeleteTarget(null);
          void (async () => {
            const result = await deleteReminder(id);
            if (result.ok) toast.success(result.message ?? "Pengingat dihapus.");
            else toast.error(result.error ?? "Pengingat gagal dihapus.");
          })();
        }}
      />

      <ConfirmDialog
        open={unlinkOpen}
        onOpenChange={setUnlinkOpen}
        title={t("Putuskan tautan Telegram?")}
        description={t("Bot berhenti mengirim sampai ditautkan ulang.")}
        confirmLabel={t("Putuskan tautan")}
        onConfirm={() => {
          setUnlinkOpen(false);
          void (async () => {
            const result = await unlinkTelegram();
            if (result.ok) {
              setLinkInfo(null);
              toast.success(result.message ?? "Telegram diputuskan.");
            } else {
              toast.error(result.error ?? "Gagal memutuskan tautan Telegram.");
            }
          })();
        }}
      />
    </div>
  );
}
