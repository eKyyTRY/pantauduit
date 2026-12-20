"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { addMonths, format, parseISO } from "date-fns";
import {
  Archive,
  ArchiveRestore,
  CalendarClock,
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
import { Money, useMoney } from "@/components/money";
import { ChartCard } from "@/components/charts";
import { DynamicIcon } from "@/components/icons";
import { EmptyState, PageSkeleton } from "@/components/states";
import { ContributionDialog, GoalDialog } from "@/components/app/goal-dialogs";
import { useStore } from "@/lib/store";
import { D, getGoalProgress, getGoalReminders, roundMoney } from "@/lib/finance";
import { daysBetween, formatDateID, formatPercent, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { GoalContribution } from "@/lib/types";

export default function GoalDetailPage() {
  const params = useParams<{ id: string }>();
  const goalId = typeof params.id === "string" ? params.id : params.id?.[0] ?? "";
  const { store, ready, archiveGoal, deleteGoal, deleteContribution } = useStore();
  const { format: formatMoney, short: formatMoneyShort } = useMoney();
  const router = useRouter();
  const today = todayISO();

  const [editOpen, setEditOpen] = useState(false);
  const [contributionDialog, setContributionDialog] = useState<{ editing: GoalContribution | null } | null>(null);
  const [deleteGoalOpen, setDeleteGoalOpen] = useState(false);
  const [deleteContributionTarget, setDeleteContributionTarget] = useState<GoalContribution | null>(null);

  const goal = store.saving_goals.find((item) => item.id === goalId);

  const contributions = useMemo(
    () =>
      store.goal_contributions
        .filter((item) => item.goal_id === goalId)
        .sort((a, b) => a.contributed_at.localeCompare(b.contributed_at)),
    [store.goal_contributions, goalId],
  );

  if (!ready) return <PageSkeleton />;

  if (!goal) {
    return (
      <div className="space-y-6">
        <PageHeader title="Target tidak ditemukan" backHref="/saving-goals" />
        <EmptyState
          icon={<Target className="size-5" aria-hidden="true" />}
          title="Target tidak ditemukan"
          description="Target mungkin sudah dihapus. Kembali ke daftar target untuk memilih target lain."
          action={
            <Link
              href="/saving-goals"
              className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Kembali ke Target Tabungan
            </Link>
          }
        />
      </div>
    );
  }

  const progress = getGoalProgress(store, goal);
  const reminders = getGoalReminders(store, progress);
  const excess = roundMoney(D(progress.saved).minus(D(goal.target_amount)));
  const daysLeft = daysBetween(today, goal.deadline);
  const archived = goal.status === "archived";
  const maxContribution = contributions.reduce((max, item) => Math.max(max, item.amount), 0);
  const projectedDate =
    progress.projected_months !== null && progress.projected_months > 0
      ? format(addMonths(parseISO(today), progress.projected_months), "yyyy-MM-dd")
      : null;
  const latestFirst = [...contributions].reverse();

  const handleArchive = () => {
    const result = archiveGoal(goal.id, !archived);
    if (result.ok) toast.success(result.message ?? "Target diperbarui.");
    else toast.error(result.error ?? "Target gagal diperbarui.");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        backHref="/saving-goals"
        title={goal.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>
              Mulai {formatDateID(goal.start_date)} · Tenggat {formatDateID(goal.deadline)}
            </span>
            <StatusBadge tone={goalStatusTone(progress.status_label)}>{progress.status_label}</StatusBadge>
            {excess > 0 ? <StatusBadge tone="success">Target terlampaui</StatusBadge> : null}
            {archived ? <StatusBadge tone="neutral">Arsip</StatusBadge> : null}
          </span>
        }
        actions={
          <>
            <Button
              type="button"
              size="sm"
              className="h-10 rounded-xl px-3.5"
              onClick={() => setContributionDialog({ editing: null })}
              disabled={archived}
            >
              <Plus className="size-4" aria-hidden="true" />
              Tambah Kontribusi
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-xl border-line"
              onClick={() => setEditOpen(true)}
            >
              <Pencil className="size-4" aria-hidden="true" />
              Edit
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-xl border-line"
              onClick={handleArchive}
            >
              {archived ? (
                <ArchiveRestore className="size-4" aria-hidden="true" />
              ) : (
                <Archive className="size-4" aria-hidden="true" />
              )}
              {archived ? "Aktifkan" : "Arsipkan"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-xl border-line text-danger hover:border-danger/50 hover:text-danger"
              onClick={() => setDeleteGoalOpen(true)}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Hapus
            </Button>
          </>
        }
      />

      {archived ? (
        <p className="rounded-xl border border-line bg-surface-2 p-3 text-xs text-muted-foreground">
          Target ini diarsipkan: tidak muncul di dashboard, tetapi riwayat kontribusinya tetap tersimpan. Aktifkan
          kembali untuk melanjutkan.
        </p>
      ) : null}

      {reminders.length > 0 ? (
        <section className="rounded-2xl border border-warning/30 bg-warning/10 p-4" aria-label="Pengingat target">
          <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-warning">
            <TriangleAlert className="size-4" aria-hidden="true" />
            Pengingat
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-xs text-warning">
            {reminders.map((reminder) => (
              <li key={reminder}>{reminder}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card-panel p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <IconBadge icon={<DynamicIcon name={goal.icon} className="size-5" />} color={goal.color} className="size-12" />
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Terkumpul dari target</p>
                <p className="tabular text-2xl font-bold text-ink sm:text-3xl">
                  <Money value={progress.saved} />{" "}
                  <span className="text-sm font-medium text-muted-foreground">
                    / <Money value={goal.target_amount} />
                  </span>
                </p>
              </div>
            </div>
            <span className="tabular text-2xl font-bold text-ink">{formatPercent(progress.progress_pct)}</span>
          </div>
          <ProgressLine
            value={progress.progress_pct}
            color={goal.color}
            label={`Progres ${goal.name}`}
            className="h-3"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="tabular">
              Sisa target: <Money value={progress.remaining} className="font-medium text-ink" />
            </span>
            <span>
              Tenggat {formatDateID(goal.deadline)} ·{" "}
              {daysLeft < 0
                ? `lewat ${Math.abs(daysLeft)} hari`
                : daysLeft === 0
                  ? "hari ini"
                  : `${daysLeft} hari lagi`}
            </span>
          </div>
          {excess > 0 ? (
            <p className="tabular mt-3 rounded-xl border border-primary/30 bg-primary/10 p-3 text-xs text-primary">
              Target terlampaui sebesar <Money value={excess} className="font-semibold" />. Anda dapat menaikkan target
              atau membiarkannya.
            </p>
          ) : null}
          {goal.notes ? <p className="mt-3 text-sm text-muted-foreground">{goal.notes}</p> : null}
        </section>

        <section className="card-panel p-5">
          <h2 className="mb-4 text-base font-semibold text-ink">Rencana pencapaian</h2>
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
              <dt className="text-xs text-muted-foreground">Kebutuhan per bulan</dt>
              <dd className="tabular font-semibold text-ink">
                <Money value={progress.monthly_needed} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
              <dt className="text-xs text-muted-foreground">Bulan tersisa</dt>
              <dd className="tabular font-medium text-ink">{progress.months_left} bulan</dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
              <dt className="text-xs text-muted-foreground">Rata-rata kontribusi 3 bulan</dt>
              <dd className="tabular font-medium text-ink">
                <Money value={progress.avg_monthly_contribution} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
              <dt className="text-xs text-muted-foreground">Proyeksi selesai</dt>
              <dd className="text-right font-medium text-ink">
                {progress.remaining === 0 ? (
                  "Tercapai"
                ) : progress.projected_months === null ? (
                  <span className="text-muted-foreground">Belum ada data</span>
                ) : (
                  <span className="tabular">
                    {progress.projected_months} bulan lagi
                    {projectedDate ? (
                      <span className="block text-xs text-muted-foreground">
                        sekitar {formatDateID(projectedDate)}
                      </span>
                    ) : null}
                  </span>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-xs text-muted-foreground">Status</dt>
              <dd>
                <StatusBadge tone={goalStatusTone(progress.status_label)}>{progress.status_label}</StatusBadge>
              </dd>
            </div>
          </dl>
          <p className="mt-4 flex items-start gap-1.5 text-xs text-muted-foreground">
            <CalendarClock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            Kebutuhan per bulan = sisa target ÷ bulan tersisa. Proyeksi memakai rata-rata kontribusi 3 bulan terakhir.
          </p>
        </section>
      </div>

      <ChartCard
        title="Bagaimana ritme kontribusi Anda?"
        description="Setiap batang adalah satu kontribusi pada tanggalnya. Kontribusi adalah earmark, bukan transaksi dompet."
        summary={
          contributions.length > 0
            ? `${contributions.length} kontribusi dengan total ${formatMoney(progress.saved)}. Kontribusi terbesar ${formatMoney(maxContribution)}.`
            : "Belum ada kontribusi untuk target ini."
        }
        table={
          <table className="w-full min-w-[360px] text-left text-xs">
            <thead className="text-muted-foreground">
              <tr className="border-b border-line">
                <th className="py-2 pr-3 font-medium">Tanggal</th>
                <th className="py-2 pr-3 font-medium">Catatan</th>
                <th className="py-2 text-right font-medium">Nominal</th>
              </tr>
            </thead>
            <tbody>
              {latestFirst.map((item) => (
                <tr key={item.id} className="border-b border-line/60">
                  <td className="py-2 pr-3 text-muted-foreground">{formatDateID(item.contributed_at)}</td>
                  <td className="py-2 pr-3 text-ink">{item.note || "—"}</td>
                  <td className="py-2 text-right">
                    <Money value={item.amount} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        }
      >
        {contributions.length === 0 ? (
          <EmptyState
            title="Belum ada kontribusi"
            description="Catat kontribusi pertama untuk melihat grafik ritme kontribusi dan proyeksi selesai."
            action={
              <Button
                type="button"
                size="sm"
                className="rounded-xl"
                onClick={() => setContributionDialog({ editing: null })}
                disabled={archived}
              >
                <Plus className="size-4" aria-hidden="true" />
                Tambah kontribusi
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            <div
              className="flex h-44 items-end gap-1.5 overflow-x-auto pb-1"
              role="img"
              aria-label={`Grafik ${contributions.length} kontribusi target ${goal.name}`}
            >
              {contributions.map((item) => {
                const heightPct = maxContribution > 0 ? Math.max((item.amount / maxContribution) * 100, 4) : 4;
                return (
                  <div
                    key={item.id}
                    title={`${formatDateID(item.contributed_at)} · ${formatMoney(item.amount)}${item.note ? ` · ${item.note}` : ""}`}
                    className="flex h-full min-w-6 flex-1 flex-col items-center justify-end gap-1"
                  >
                    <span className="tabular whitespace-nowrap text-xs text-muted-foreground">
                      {formatMoneyShort(item.amount)}
                    </span>
                    <span
                      className="w-full max-w-10 rounded-t-md"
                      style={{ height: `${heightPct}%`, backgroundColor: goal.color }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between gap-2 text-xs text-muted-foreground">
              <span>{formatDateID(contributions[0].contributed_at)}</span>
              <span>{formatDateID(contributions[contributions.length - 1].contributed_at)}</span>
            </div>
          </div>
        )}
      </ChartCard>

      <section className="card-panel p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-ink">Riwayat kontribusi</h2>
            <p className="text-xs text-muted-foreground">
              {contributions.length} kontribusi · Total <Money value={progress.saved} className="font-medium text-ink" />.
              Kontribusi tidak mengurangi saldo dompet mana pun.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 rounded-xl border-line"
            onClick={() => setContributionDialog({ editing: null })}
            disabled={archived}
          >
            <Plus className="size-4" aria-hidden="true" />
            Kontribusi
          </Button>
        </div>
        {latestFirst.length === 0 ? (
          <EmptyState
            title="Belum ada kontribusi"
            description="Mulai catat kontribusi agar progres target bertambah."
          />
        ) : (
          <ul className="divide-y divide-line">
            {latestFirst.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">{formatDateID(item.contributed_at)}</p>
                  <p className="truncate text-xs text-muted-foreground">{item.note || "Kontribusi"}</p>
                </div>
                <Money
                  value={item.amount}
                  className={cn("text-sm font-semibold", item.amount > 0 ? "text-primary" : "text-ink")}
                />
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9 text-muted-foreground hover:text-ink"
                    aria-label={`Edit kontribusi ${formatDateID(item.contributed_at)}`}
                    onClick={() => setContributionDialog({ editing: item })}
                  >
                    <Pencil className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9 text-muted-foreground hover:text-danger"
                    aria-label={`Hapus kontribusi ${formatDateID(item.contributed_at)}`}
                    onClick={() => setDeleteContributionTarget(item)}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editOpen ? <GoalDialog key={goal.id} editing={goal} onClose={() => setEditOpen(false)} /> : null}

      {contributionDialog ? (
        <ContributionDialog
          key={contributionDialog.editing?.id ?? "new"}
          goal={goal}
          editing={contributionDialog.editing}
          onClose={() => setContributionDialog(null)}
        />
      ) : null}

      <ConfirmDialog
        open={deleteGoalOpen}
        onOpenChange={setDeleteGoalOpen}
        title="Hapus target tabungan?"
        description={`Target "${goal.name}" beserta seluruh riwayat kontribusinya akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Hapus target"
        onConfirm={() => {
          const result = deleteGoal(goal.id);
          if (result.ok) {
            toast.success(result.message ?? "Target dihapus.");
            router.push("/saving-goals");
          } else {
            toast.error(result.error ?? "Target gagal dihapus.");
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteContributionTarget)}
        onOpenChange={(open) => !open && setDeleteContributionTarget(null)}
        title="Hapus kontribusi?"
        description={
          deleteContributionTarget
            ? `Kontribusi ${formatMoney(deleteContributionTarget.amount)} tanggal ${formatDateID(deleteContributionTarget.contributed_at)} akan dihapus. Progres target dihitung ulang.`
            : ""
        }
        confirmLabel="Hapus kontribusi"
        onConfirm={() => {
          if (!deleteContributionTarget) return;
          const result = deleteContribution(deleteContributionTarget.id);
          if (result.ok) toast.success(result.message ?? "Kontribusi dihapus.");
          else toast.error(result.error ?? "Kontribusi gagal dihapus.");
          setDeleteContributionTarget(null);
        }}
      />
    </div>
  );
}
