"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Pencil,
  Plus,
  Target,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  ConfirmDialog,
  IconBadge,
  PageHeader,
  ProgressLine,
  StatusBadge,
  goalStatusTone,
} from "@/components/controls";
import { KpiCard } from "@/components/kpi-card";
import { Money } from "@/components/money";
import { DynamicIcon } from "@/components/icons";
import { EmptyState, PageSkeleton } from "@/components/states";
import { ContributionDialog, GoalDialog } from "@/components/app/goal-dialogs";
import { useStore } from "@/lib/store";
import { D, getAllGoalProgress, getGoalProgress, getGoalReminders, roundMoney } from "@/lib/finance";
import { daysBetween, formatDateID, formatPercent, todayISO } from "@/lib/format";
import type { GoalContribution, SavingGoal } from "@/lib/types";

function deadlineLabel(deadline: string, today: string): string {
  const days = daysBetween(today, deadline);
  if (days < 0) return `Lewat ${Math.abs(days)} hari`;
  if (days === 0) return "Hari ini";
  return `${days} hari lagi`;
}

export default function SavingGoalsPage() {
  const { store, ready, archiveGoal, deleteGoal } = useStore();
  const today = todayISO();

  const [dialog, setDialog] = useState<{ open: boolean; editing: SavingGoal | null }>({ open: false, editing: null });
  const [contributionGoal, setContributionGoal] = useState<SavingGoal | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SavingGoal | null>(null);

  const activeGoals = useMemo(() => getAllGoalProgress(store), [store]);
  const archivedGoals = useMemo(
    () => store.saving_goals.filter((goal) => goal.status === "archived").map((goal) => getGoalProgress(store, goal)),
    [store],
  );

  const totals = useMemo(() => {
    let target = D(0);
    let saved = D(0);
    let remaining = D(0);
    let achieved = 0;
    for (const progress of activeGoals) {
      target = target.plus(D(progress.goal.target_amount));
      saved = saved.plus(D(progress.saved));
      remaining = remaining.plus(D(progress.remaining));
      if (progress.status_label === "Tercapai") achieved += 1;
    }
    return {
      target: roundMoney(target),
      saved: roundMoney(saved),
      remaining: roundMoney(remaining),
      achieved,
    };
  }, [activeGoals]);

  if (!ready) return <PageSkeleton />;

  const handleArchive = (goal: SavingGoal, archived: boolean) => {
    const result = archiveGoal(goal.id, archived);
    if (result.ok) toast.success(result.message ?? "Target diperbarui.");
    else toast.error(result.error ?? "Target gagal diperbarui.");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Target Tabungan"
        description="Rencanakan target tabungan dan pantau progresnya. Kontribusi target adalah earmark dan tidak mengurangi saldo dompet."
        actions={
          <Button
            type="button"
            size="sm"
            className="h-10 rounded-xl px-3.5"
            onClick={() => setDialog({ open: true, editing: null })}
          >
            <Plus className="size-4" aria-hidden="true" />
            Tambah Target
          </Button>
        }
      />

      {store.saving_goals.length === 0 ? (
        <EmptyState
          icon={<Target className="size-5" aria-hidden="true" />}
          title="Belum ada target tabungan"
          description="Buat target pertama, misalnya dana darurat, laptop baru, atau liburan. Anda bisa mencatat kontribusi kapan saja tanpa mengubah saldo dompet."
          action={
            <Button
              type="button"
              size="sm"
              className="rounded-xl"
              onClick={() => setDialog({ open: true, editing: null })}
            >
              <Plus className="size-4" aria-hidden="true" />
              Buat target pertama
            </Button>
          }
          className="py-14"
        />
      ) : (
        <>
          <section aria-label="Ringkasan target" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard featured label="Total Terkumpul" value={<Money value={totals.saved} />} sublabel="Dari seluruh target aktif" />
            <KpiCard label="Total Target" value={<Money value={totals.target} />} sublabel={`${activeGoals.length} target aktif`} />
            <KpiCard label="Sisa Target" value={<Money value={totals.remaining} />} sublabel="Total kekurangan dari target aktif" />
            <KpiCard
              label="Target Tercapai"
              value={<span className="tabular">{totals.achieved}</span>}
              sublabel={`${archivedGoals.length} target diarsipkan`}
            />
          </section>

          <section className="space-y-3">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-ink">Target aktif</h2>
              <p className="text-xs text-muted-foreground">
                Diurutkan berdasarkan tenggat terdekat. Status dihitung otomatis dari kontribusi dan rata-rata 3 bulan
                terakhir.
              </p>
            </div>
            {activeGoals.length === 0 ? (
              <EmptyState
                title="Tidak ada target aktif"
                description="Semua target sudah diarsipkan. Aktifkan kembali atau buat target baru."
                action={
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-xl"
                    onClick={() => setDialog({ open: true, editing: null })}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Tambah target
                  </Button>
                }
              />
            ) : (
              <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {activeGoals.map((progress) => {
                  const goal = progress.goal;
                  const excess = roundMoney(D(progress.saved).minus(D(goal.target_amount)));
                  const reminders = getGoalReminders(store, progress);
                  const daysLeft = daysBetween(today, goal.deadline);
                  return (
                    <li key={goal.id} className="card-panel flex flex-col gap-4 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <IconBadge icon={<DynamicIcon name={goal.icon} className="size-4" />} color={goal.color} />
                          <div className="min-w-0 space-y-1">
                            <Link
                              href={`/saving-goals/${goal.id}`}
                              className="block truncate text-sm font-semibold text-ink hover:text-primary"
                            >
                              {goal.name}
                            </Link>
                            <p className="text-xs text-muted-foreground">
                              Tenggat {formatDateID(goal.deadline)} · {deadlineLabel(goal.deadline, today)}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <StatusBadge tone={goalStatusTone(progress.status_label)}>{progress.status_label}</StatusBadge>
                          {excess > 0 ? <StatusBadge tone="success">Target terlampaui</StatusBadge> : null}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <ProgressLine value={progress.progress_pct} color={goal.color} label={`Progres ${goal.name}`} />
                        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span className="tabular">
                            <Money value={progress.saved} className="font-medium text-ink" /> dari{" "}
                            <Money value={goal.target_amount} />
                          </span>
                          <span className="tabular font-medium text-ink">{formatPercent(progress.progress_pct)}</span>
                        </div>
                        {excess > 0 ? (
                          <p className="tabular text-xs text-primary">
                            Lebih <Money value={excess} /> dari target.
                          </p>
                        ) : null}
                      </div>

                      <dl className="grid grid-cols-2 gap-3 border-t border-line pt-3 text-xs">
                        <div>
                          <dt className="text-muted-foreground">Sisa target</dt>
                          <dd className="mt-0.5 font-semibold text-ink">
                            <Money value={progress.remaining} />
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Perlu per bulan</dt>
                          <dd className="mt-0.5 font-semibold text-ink">
                            <Money value={progress.monthly_needed} />
                          </dd>
                        </div>
                      </dl>

                      {reminders.length > 0 ? (
                        <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-2.5 text-xs text-warning">
                          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                          <span>{reminders[0]}</span>
                        </div>
                      ) : null}

                      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-3">
                        <Button
                          type="button"
                          size="sm"
                          className="h-9 rounded-xl"
                          onClick={() => setContributionGoal(goal)}
                        >
                          <Plus className="size-4" aria-hidden="true" />
                          Kontribusi
                        </Button>
                        <Link
                          href={`/saving-goals/${goal.id}`}
                          className="inline-flex h-9 items-center justify-center rounded-xl border border-line bg-surface-2 px-3 text-sm font-medium text-ink transition-colors hover:border-primary/50"
                        >
                          Detail
                        </Link>
                        <div className="ml-auto flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-9 text-muted-foreground hover:text-ink"
                            aria-label={`Edit target ${goal.name}`}
                            onClick={() => setDialog({ open: true, editing: goal })}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-9 text-muted-foreground hover:text-ink"
                            aria-label={`Arsipkan target ${goal.name}`}
                            onClick={() => handleArchive(goal, true)}
                          >
                            <Archive className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-9 text-muted-foreground hover:text-danger"
                            aria-label={`Hapus target ${goal.name}`}
                            onClick={() => setDeleteTarget(goal)}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                      {daysLeft < 0 && progress.status_label !== "Tercapai" ? (
                        <p className="text-xs text-danger">
                          Tenggat sudah lewat {Math.abs(daysLeft)} hari. Target tetap dihitung dan dapat dilanjutkan.
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {archivedGoals.length > 0 ? (
            <section className="card-panel p-4 sm:p-5">
              <div className="mb-3 space-y-1">
                <h2 className="text-base font-semibold text-ink">Target diarsipkan</h2>
                <p className="text-xs text-muted-foreground">
                  Target arsip tidak muncul di dashboard, tetapi riwayat kontribusinya tetap tersimpan.
                </p>
              </div>
              <ul className="divide-y divide-line">
                {archivedGoals.map((progress) => {
                  const goal = progress.goal;
                  return (
                    <li key={goal.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <IconBadge
                          icon={<DynamicIcon name={goal.icon} className="size-4" />}
                          color={goal.color}
                          className="opacity-60"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/saving-goals/${goal.id}`}
                              className="truncate text-sm font-medium text-muted-foreground hover:text-ink"
                            >
                              {goal.name}
                            </Link>
                            <StatusBadge tone="neutral">Arsip</StatusBadge>
                          </div>
                          <p className="tabular text-xs text-muted-foreground">
                            <Money value={progress.saved} /> dari <Money value={goal.target_amount} /> ·{" "}
                            {formatPercent(progress.progress_pct)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 self-end sm:self-auto">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-9 text-muted-foreground hover:text-primary"
                          aria-label={`Aktifkan kembali target ${goal.name}`}
                          onClick={() => handleArchive(goal, false)}
                        >
                          <ArchiveRestore className="size-4" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-9 text-muted-foreground hover:text-danger"
                          aria-label={`Hapus target ${goal.name}`}
                          onClick={() => setDeleteTarget(goal)}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </>
      )}

      {dialog.open ? (
        <GoalDialog
          key={dialog.editing?.id ?? "new"}
          editing={dialog.editing}
          onClose={() => setDialog({ open: false, editing: null })}
        />
      ) : null}

      {contributionGoal ? (
        <ContributionDialog
          key={`${contributionGoal.id}-new`}
          goal={contributionGoal}
          editing={null as GoalContribution | null}
          onClose={() => setContributionGoal(null)}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Hapus target tabungan?"
        description={
          deleteTarget
            ? `Target "${deleteTarget.name}" beserta seluruh riwayat kontribusinya akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`
            : ""
        }
        confirmLabel="Hapus target"
        onConfirm={() => {
          if (!deleteTarget) return;
          const result = deleteGoal(deleteTarget.id);
          if (result.ok) toast.success(result.message ?? "Target dihapus.");
          else toast.error(result.error ?? "Target gagal dihapus.");
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
