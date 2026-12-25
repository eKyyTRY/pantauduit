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
import { UpgradeNotice } from "@/components/plan-gate";
import { hasCapacity, limitMessage } from "@/lib/entitlements";
import { D, getAllGoalProgress, getGoalProgress, getGoalReminders, roundMoney } from "@/lib/finance";
import { daysBetween, formatDateID, formatPercent, todayISO } from "@/lib/format";
import type { GoalContribution, SavingGoal } from "@/lib/types";
import { useI18n } from "@/lib/i18n";

function deadlineLabel(deadline: string, today: string, t: (text: string) => string): string {
  const days = daysBetween(today, deadline);
  if (days < 0) return `${t("Lewat")} ${Math.abs(days)} ${t("hari")}`;
  if (days === 0) return t("Hari ini");
  return `${days} ${t("hari lagi")}`;
}

export default function SavingGoalsPage() {
  const { store, ready, archiveGoal, deleteGoal, entitlements } = useStore();
  const { t } = useI18n();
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

  const activeGoalCount = store.saving_goals.filter((goal) => goal.status !== "archived").length;
  const goalAtLimit = !hasCapacity(activeGoalCount, entitlements.maxGoals);
  const goalLimitMessage = limitMessage(entitlements, "target tabungan", entitlements.maxGoals);

  const handleArchive = async (goal: SavingGoal, archived: boolean) => {
    const result = await archiveGoal(goal.id, archived);
    if (result.ok) toast.success(result.message ?? t("Target diperbarui."));
    else toast.error(result.error ?? t("Target gagal diperbarui."));
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Target Tabungan"
        description="Rencanakan target dan pantau kontribusi."
        actions={
          <Button
            type="button"
            size="sm"
            className="h-10 rounded-xl px-3.5"
            disabled={goalAtLimit}
            title={goalAtLimit ? goalLimitMessage : undefined}
            onClick={() => setDialog({ open: true, editing: null })}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t("Tambah target")}
          </Button>
        }
      />

      {goalAtLimit ? <UpgradeNotice message={goalLimitMessage} compact /> : null}

      {store.saving_goals.length === 0 ? (
        <EmptyState
          icon={<Target className="size-5" aria-hidden="true" />}
          title="Belum ada target"
          action={
            <Button
              type="button"
              size="sm"
              className="rounded-xl"
              disabled={goalAtLimit}
              title={goalAtLimit ? goalLimitMessage : undefined}
              onClick={() => setDialog({ open: true, editing: null })}
            >
              <Plus className="size-4" aria-hidden="true" />
              {t("Buat target")}
            </Button>
          }
          className="py-14"
        />
      ) : (
        <>
          <section aria-label="Ringkasan target" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <KpiCard featured label="Terkumpul" value={<Money value={totals.saved} />} />
            <KpiCard label="Target" value={<Money value={totals.target} />} sublabel={`${activeGoals.length} ${t("aktif")}`} />
            <KpiCard label="Sisa" value={<Money value={totals.remaining} />} />
            <KpiCard
              className="col-span-2 sm:col-span-1"
              label="Tercapai"
              value={<span className="tabular">{totals.achieved}</span>}
              sublabel={`${archivedGoals.length} ${t("arsip")}`}
            />
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Aktif")}</h2>
            {activeGoals.length === 0 ? (
              <EmptyState
                title="Tidak ada target aktif"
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
                              {t("Tenggat")} {formatDateID(goal.deadline)} · {deadlineLabel(goal.deadline, today, t)}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <StatusBadge tone={goalStatusTone(progress.status_label)}>{t(progress.status_label)}</StatusBadge>
                          {excess > 0 ? <StatusBadge tone="success">{t("Target terlampaui")}</StatusBadge> : null}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <ProgressLine value={progress.progress_pct} color={goal.color} label={`${t("Progres")} ${goal.name}`} />
                        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span className="tabular">
                            <Money value={progress.saved} className="font-medium text-ink" /> {t("dari")}{" "}
                            <Money value={goal.target_amount} />
                          </span>
                          <span className="tabular font-medium text-ink">{formatPercent(progress.progress_pct)}</span>
                        </div>
                        {excess > 0 ? (
                          <p className="tabular text-xs text-primary">
                            {t("Lebih")} <Money value={excess} /> {t("dari target.")}
                          </p>
                        ) : null}
                      </div>

                      <dl className="grid grid-cols-2 gap-3 border-t border-line pt-3 text-xs">
                        <div>
                          <dt className="text-muted-foreground">{t("Sisa target")}</dt>
                          <dd className="mt-0.5 font-semibold text-ink">
                            <Money value={progress.remaining} />
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">{t("Perlu per bulan")}</dt>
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
                          {t("Kontribusi")}
                        </Button>
                        <Link
                          href={`/saving-goals/${goal.id}`}
                          className="inline-flex h-11 items-center justify-center rounded-xl border border-line bg-surface-2 px-3 text-sm font-medium text-ink transition-colors hover:border-primary/50 sm:h-9"
                        >
                          {t("Detail")}
                        </Link>
                        <div className="ml-auto flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                            aria-label={`Ubah target ${goal.name}`}
                            onClick={() => setDialog({ open: true, editing: goal })}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                            aria-label={`Arsipkan target ${goal.name}`}
                            onClick={() => void handleArchive(goal, true)}
                          >
                            <Archive className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-11 text-muted-foreground hover:text-danger sm:size-9"
                            aria-label={`Hapus target ${goal.name}`}
                            onClick={() => setDeleteTarget(goal)}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                      {daysLeft < 0 && progress.status_label !== "Tercapai" ? (
                        <p className="text-xs text-danger">{t("Lewat")} {Math.abs(daysLeft)} {t("hari")}</p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {archivedGoals.length > 0 ? (
            <section className="card-panel p-4 sm:p-5">
              <h2 className="mb-3 text-sm font-semibold tracking-tight text-ink">{t("Arsip")}</h2>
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
                            <StatusBadge tone="neutral">{t("Arsip")}</StatusBadge>
                          </div>
                          <p className="tabular text-xs text-muted-foreground">
                            <Money value={progress.saved} /> {t("dari")} <Money value={goal.target_amount} /> ·{" "}
                            {formatPercent(progress.progress_pct)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 self-end sm:self-auto">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-11 text-muted-foreground hover:text-primary sm:size-9"
                          aria-label={`Aktifkan kembali target ${goal.name}`}
                          onClick={() => void handleArchive(goal, false)}
                        >
                          <ArchiveRestore className="size-4" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-11 text-muted-foreground hover:text-danger sm:size-9"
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
        title={t("Hapus target tabungan?")}
        description={
          deleteTarget
            ? `"${deleteTarget.name}" dan riwayat kontribusinya akan dihapus.`
            : ""
        }
        confirmLabel={t("Hapus")}
        onConfirm={() => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          setDeleteTarget(null);
          void (async () => {
            const result = await deleteGoal(target.id);
            if (result.ok) toast.success(result.message ?? t("Target dihapus."));
            else toast.error(result.error ?? t("Target gagal dihapus."));
          })();
        }}
      />
    </div>
  );
}
