"use client";

import { useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { Info } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/controls";
import { DynamicIcon } from "@/components/icons";
import { useStore } from "@/lib/store";
import { formatRupiah, parseAmount, todayISO } from "@/lib/format";
import { GOAL_ICONS, PALETTE, type ContributionFormInput, type GoalFormInput } from "@/lib/validation";
import { cn } from "@/lib/utils";
import type { GoalContribution, SavingGoal } from "@/lib/types";

function parseMoneyInput(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (/^0+([.,]0+)?$/.test(trimmed)) return 0;
  return parseAmount(trimmed);
}

export function GoalDialog({ editing, onClose }: { editing: SavingGoal | null; onClose: () => void }) {
  const { saveGoal } = useStore();
  const today = todayISO();
  const defaultDeadline = format(addDays(parseISO(today), 90), "yyyy-MM-dd");
  const [name, setName] = useState(editing?.name ?? "");
  const [targetText, setTargetText] = useState(editing ? String(editing.target_amount) : "");
  const [startDate, setStartDate] = useState(editing?.start_date ?? today);
  const [deadline, setDeadline] = useState(editing?.deadline ?? defaultDeadline);
  const [icon, setIcon] = useState(editing?.icon ?? "shield");
  const [color, setColor] = useState(editing?.color ?? PALETTE[0]);
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const targetParsed = parseMoneyInput(targetText);
  const deadlineMin = editing && editing.deadline < today ? editing.deadline : today;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    if (!name.trim()) {
      setError("Nama target wajib diisi.");
      return;
    }
    if (targetParsed === null || targetParsed <= 0) {
      setError("Nominal target harus lebih dari 0. Contoh: 10000000 atau 10jt.");
      return;
    }
    if (!startDate) {
      setError("Tanggal mulai wajib diisi.");
      return;
    }
    if (startDate > today) {
      setError("Tanggal mulai tidak boleh di masa depan.");
      return;
    }
    if (!deadline) {
      setError("Batas waktu wajib diisi.");
      return;
    }
    if (deadline < startDate) {
      setError("Batas waktu tidak boleh sebelum tanggal mulai.");
      return;
    }
    if ((!editing || deadline !== editing.deadline) && deadline < today) {
      setError("Batas waktu tidak boleh sebelum hari ini.");
      return;
    }
    const input: GoalFormInput = {
      name,
      target_amount: targetParsed,
      deadline,
      start_date: startDate,
      icon,
      color,
      notes,
    };
    setSaving(true);
    const result = await saveGoal(input, editing?.id);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Target gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Target disimpan.");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">
            {editing ? "Ubah target tabungan" : "Tambah target tabungan"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Tentukan nominal target dan tenggat. Kontribusi ke target bersifat earmark dan tidak mengurangi saldo
            dompet.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Field label="Nama target" htmlFor="goal-name" error={error}>
            <Input
              id="goal-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Contoh: Dana Darurat"
              maxLength={60}
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          <Field
            label="Nominal target"
            htmlFor="goal-target"
            hint={
              targetParsed !== null && targetParsed > 0
                ? `Terbaca: ${formatRupiah(targetParsed)}`
                : "Contoh: 10000000, 10jt, 2,5jt"
            }
          >
            <Input
              id="goal-target"
              value={targetText}
              onChange={(event) => setTargetText(event.target.value)}
              placeholder="0"
              inputMode="decimal"
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tanggal mulai" htmlFor="goal-start">
              <input
                id="goal-start"
                type="date"
                className="field-base h-10"
                value={startDate}
                max={today}
                onChange={(event) => setStartDate(event.target.value)}
              />
            </Field>
            <Field label="Batas waktu" htmlFor="goal-deadline">
              <input
                id="goal-deadline"
                type="date"
                className="field-base h-10"
                value={deadline}
                min={deadlineMin}
                onChange={(event) => setDeadline(event.target.value)}
              />
            </Field>
          </div>
          <Field label="Warna" htmlFor="goal-color">
            <div id="goal-color" className="flex flex-wrap gap-2" role="group" aria-label="Pilih warna target">
              {PALETTE.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`Warna ${swatch}`}
                  aria-pressed={color === swatch}
                  onClick={() => setColor(swatch)}
                  className={cn(
                    "size-8 rounded-full border-2 transition-transform",
                    color === swatch ? "scale-110 border-ink" : "border-transparent",
                  )}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </Field>
          <Field label="Ikon" htmlFor="goal-icon">
            <div id="goal-icon" className="flex flex-wrap gap-2" role="group" aria-label="Pilih ikon target">
              {GOAL_ICONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-label={`Ikon ${item}`}
                  aria-pressed={icon === item}
                  onClick={() => setIcon(item)}
                  className={cn(
                    "inline-flex size-9 items-center justify-center rounded-xl border transition-colors",
                    icon === item
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-line bg-surface-2 text-muted-foreground hover:text-ink",
                  )}
                >
                  <DynamicIcon name={item} className="size-4" />
                </button>
              ))}
            </div>
          </Field>
          <Field label="Catatan (opsional)" htmlFor="goal-notes">
            <Textarea
              id="goal-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Untuk apa target ini?"
              maxLength={240}
              rows={2}
              className="min-h-16 rounded-xl border-line bg-surface-2 px-3 py-2 text-sm text-ink"
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="h-10 rounded-xl border-line" disabled={saving} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" className="h-10 rounded-xl" disabled={saving}>
              {saving ? "Menyimpan..." : editing ? "Simpan perubahan" : "Tambah target"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ContributionDialog({
  goal,
  editing,
  onClose,
}: {
  goal: SavingGoal;
  editing: GoalContribution | null;
  onClose: () => void;
}) {
  const { addContribution } = useStore();
  const today = todayISO();
  const [amountText, setAmountText] = useState(editing ? String(editing.amount) : "");
  const [date, setDate] = useState(editing?.contributed_at ?? today);
  const [note, setNote] = useState(editing?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const amountParsed = parseMoneyInput(amountText);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    if (amountParsed === null || amountParsed <= 0) {
      setError("Nominal kontribusi harus lebih dari 0. Contoh: 500000 atau 500rb.");
      return;
    }
    const input: ContributionFormInput = {
      amount: amountParsed,
      date,
      note,
    };
    setSaving(true);
    const result = await addContribution(goal.id, input, editing?.id);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Kontribusi gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Kontribusi disimpan.");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[calc(100%-1.5rem)] rounded-2xl border border-line bg-surface p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">
            {editing ? "Ubah kontribusi" : "Tambah kontribusi"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Target: {goal.name}
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-start gap-2 rounded-xl border border-brand-blue/30 bg-brand-blue/10 p-3 text-xs text-brand-blue">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            Kontribusi target adalah <span className="font-semibold">earmark</span> dan tidak mengurangi saldo dompet
            mana pun. Saldo dompet hanya berubah lewat transaksi pemasukan, pengeluaran, atau transfer.
          </p>
        </div>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Nominal kontribusi"
              htmlFor="contrib-amount"
              error={error}
              hint={amountParsed !== null && amountParsed > 0 ? `Terbaca: ${formatRupiah(amountParsed)}` : "Contoh: 500000 atau 500rb"}
            >
              <Input
                id="contrib-amount"
                value={amountText}
                onChange={(event) => setAmountText(event.target.value)}
                placeholder="0"
                inputMode="decimal"
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <Field label="Tanggal" htmlFor="contrib-date">
              <input
                id="contrib-date"
                type="date"
                className="field-base h-10"
                value={date}
                max={today}
                onChange={(event) => setDate(event.target.value)}
              />
            </Field>
          </div>
          <Field label="Catatan (opsional)" htmlFor="contrib-note">
            <Input
              id="contrib-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Contoh: Sisihkan dari bonus"
              maxLength={120}
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="h-10 rounded-xl border-line" disabled={saving} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" className="h-10 rounded-xl" disabled={saving}>
              {saving ? "Menyimpan..." : editing ? "Simpan perubahan" : "Simpan kontribusi"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
