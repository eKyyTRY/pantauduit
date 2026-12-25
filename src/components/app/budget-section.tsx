"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ConfirmDialog, Field, ProgressLine, StatusBadge } from "@/components/controls";
import { ModernSelect } from "@/components/modern-select";
import { EmptyState } from "@/components/states";
import { Money } from "@/components/money";
import { DynamicIcon } from "@/components/icons";
import { useStore } from "@/lib/store";
import { UpgradeNotice } from "@/components/plan-gate";
import { hasCapacity, limitMessage } from "@/lib/entitlements";
import { getBudgetProgress } from "@/lib/finance";
import { currentYearMonth, formatMoneyInput, formatMonthYear, formatPercent, parseAmount } from "@/lib/format";
import { BUDGET_PERIODS, BUDGET_PERIOD_LABELS } from "@/lib/validation";
import type { Budget, BudgetPeriod, BudgetStatus } from "@/lib/types";
import { useI18n } from "@/lib/i18n";

const STATUS_LABEL: Record<BudgetStatus, string> = {
  safe: "Aman",
  warning: "Waspada",
  exceeded: "Terlampaui",
};

const STATUS_TONE: Record<BudgetStatus, "success" | "warning" | "danger"> = {
  safe: "success",
  warning: "warning",
  exceeded: "danger",
};

export function BudgetSection() {
  const { t } = useI18n();
  const { store, ready, saveBudget, deleteBudget, entitlements } = useStore();
  const period = currentYearMonth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Budget | null>(null);
  const [categoryId, setCategoryId] = useState<string>("total");
  const [periodValue, setPeriodValue] = useState<BudgetPeriod>("monthly");
  const [amountInput, setAmountInput] = useState("");
  const [warnInput, setWarnInput] = useState("80");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Budget | null>(null);

  const expenseCategories = useMemo(
    () => store.categories.filter((category) => category.type === "expense" && !category.is_archived),
    [store.categories],
  );

  const progress = useMemo(
    () => getBudgetProgress(store, period.year, period.month),
    [store, period.year, period.month],
  );

  if (!ready) return null;

  const budgetAtLimit = !hasCapacity(store.budgets.length, entitlements.maxBudgets);
  const budgetLimitMessage = limitMessage(entitlements, "anggaran aktif", entitlements.maxBudgets);

  const totalBudget = progress
    .filter((item) => item.budget.category_id === null)
    .reduce((sum, item) => sum + item.budget.amount, 0);
  const totalSpent = progress.find((item) => item.budget.category_id === null)?.spent ?? 0;
  const alertCount = progress.filter((item) => item.status !== "safe").length;

  const openCreate = () => {
    setEditing(null);
    const used = new Set(store.budgets.map((budget) => budget.category_id ?? "total"));
    const nextCategory = expenseCategories.find((category) => !used.has(category.id));
    setCategoryId(used.has("total") ? nextCategory?.id ?? "total" : "total");
    setPeriodValue("monthly");
    setAmountInput("");
    setWarnInput("80");
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (budget: Budget) => {
    setEditing(budget);
    setCategoryId(budget.category_id ?? "total");
    setPeriodValue(budget.period ?? "monthly");
    setAmountInput(formatMoneyInput(String(budget.amount)));
    setWarnInput(String(budget.warn_pct));
    setFormError(null);
    setDialogOpen(true);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);
    const amount = parseAmount(amountInput);
    if (!amount) {
      setFormError("Batas anggaran harus lebih dari 0. Contoh: 1.500.000 atau 1,5jt.");
      return;
    }
    const warnPct = Number(warnInput);
    if (!Number.isFinite(warnPct) || warnPct < 1 || warnPct > 100) {
      setFormError("Peringatan harus antara 1 dan 100%.");
      return;
    }
    setSaving(true);
    const result = await saveBudget(
      {
        category_id: categoryId === "total" ? null : categoryId,
        amount,
        warn_pct: Math.round(warnPct),
        period: periodValue,
      },
      editing?.id,
    );
    setSaving(false);
    if (!result.ok) {
      setFormError(result.error ?? "Anggaran gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Anggaran disimpan.");
    setDialogOpen(false);
  };

  return (
    <section id="anggaran" aria-label={t("Anggaran")} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Anggaran")}</h2>
          <span className="text-xs text-muted-foreground">{formatMonthYear(period.year, period.month)}</span>
        </div>
        <Button
          type="button"
          size="sm"
          className="h-9 shrink-0 rounded-lg px-3"
          disabled={budgetAtLimit}
          title={budgetAtLimit ? budgetLimitMessage : undefined}
          onClick={openCreate}
        >
          <Plus className="size-4" aria-hidden="true" />
          Tambah
        </Button>
      </div>

      {budgetAtLimit ? <UpgradeNotice message={budgetLimitMessage} compact /> : null}

      <div className="card-panel overflow-hidden">
        <dl className="grid grid-cols-1 divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="space-y-1 p-4 sm:px-5">
            <dt className="section-label">{t("Anggaran")}</dt>
            <dd className="tabular text-lg font-semibold text-ink">
              <Money value={totalBudget} />
            </dd>
          </div>
          <div className="space-y-1 p-4 sm:px-5">
            <dt className="section-label">{t("Terpakai")}</dt>
            <dd className="tabular text-lg font-semibold text-danger">
              <Money value={totalSpent} />
            </dd>
            {totalBudget > 0 ? (
              <p className="tabular text-xs text-muted-foreground">
                {formatPercent((totalSpent / totalBudget) * 100)}
              </p>
            ) : null}
          </div>
          <div className="space-y-1 p-4 sm:px-5">
            <dt className="section-label">{t("Waspada")}</dt>
            <dd className="tabular text-lg font-semibold text-ink">{alertCount}</dd>
          </div>
        </dl>
      </div>

      {progress.length === 0 ? (
        <div className="card-panel">
          <EmptyState
            title={t("Belum ada anggaran")}
            action={
              <Button
                type="button"
                size="sm"
                className="rounded-xl"
                disabled={budgetAtLimit}
                title={budgetAtLimit ? budgetLimitMessage : undefined}
                onClick={openCreate}
              >
                <Plus className="size-4" aria-hidden="true" />
                Tambah anggaran
              </Button>
            }
          />
        </div>
      ) : (
        <div className="card-panel divide-y divide-line overflow-hidden">
          {progress.map((item) => {
            const category = item.budget.category_id
              ? store.categories.find((entry) => entry.id === item.budget.category_id)
              : null;
            return (
              <article key={item.budget.id} className="space-y-3 p-4 sm:px-5 sm:py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex size-9 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: category ? `${category.color}22` : "var(--surface-2)",
                        color: category?.color ?? "var(--primary)",
                      }}
                    >
                      <DynamicIcon name={category?.icon ?? "wallet"} className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-ink">{item.category_name}</h3>
                      <p className="tabular text-xs text-muted-foreground">
                        <Money value={item.budget.amount} /> · {BUDGET_PERIOD_LABELS[item.budget.period ?? "monthly"]}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <StatusBadge tone={STATUS_TONE[item.status]}>{STATUS_LABEL[item.status]}</StatusBadge>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                      aria-label={`Ubah anggaran ${item.category_name}`}
                      onClick={() => openEdit(item.budget)}
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11 text-muted-foreground hover:text-danger sm:size-9"
                      aria-label={`Hapus anggaran ${item.category_name}`}
                      onClick={() => setDeleteTarget(item.budget)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                <ProgressLine
                  value={item.pct}
                  color={`var(--${item.status === "exceeded" ? "danger" : item.status === "warning" ? "warning" : "primary"})`}
                  label={`Pemakaian anggaran ${item.category_name}`}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="tabular">
                    <Money value={item.spent} className="font-medium text-ink" /> /{" "}
                    <Money value={item.budget.amount} className="font-medium text-ink" /> ({formatPercent(item.pct)})
                  </span>
                  {item.status === "exceeded" ? (
                    <span className="flex items-center gap-1 text-danger">
                      <TriangleAlert className="size-3.5" aria-hidden="true" />
                      <Money value={item.spent - item.budget.amount} className="font-medium" />
                    </span>
                  ) : item.days_left > 0 ? (
                    <span className="tabular">
                      <Money value={item.remaining} className="font-medium text-ink" /> ·{" "}
                      <Money value={item.daily_allowance} />/hari
                    </span>
                  ) : (
                    <span className="tabular">
                      <Money value={item.remaining} className="font-medium text-ink" />
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={(open) => !saving && setDialogOpen(open)}>
        <DialogContent className="w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] max-w-md rounded-2xl border border-line bg-surface p-4 sm:p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">
              {editing ? "Ubah anggaran" : "Tambah anggaran"}
            </DialogTitle>
            <DialogDescription className="sr-only">{t("Anggaran harian, mingguan, atau bulanan")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <Field label={t("Periode")} htmlFor="budget-period">
              <div className="grid grid-cols-3 gap-2" role="group" aria-label={t("Periode anggaran")}>
                {BUDGET_PERIODS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={periodValue === item}
                    onClick={() => setPeriodValue(item)}
                    className={
                      periodValue === item
                        ? "h-11 rounded-xl border border-primary bg-primary/15 text-sm font-semibold text-primary"
                        : "h-11 rounded-xl border border-line bg-surface-2 text-sm font-medium text-muted-foreground hover:text-ink"
                    }
                  >
                    {BUDGET_PERIOD_LABELS[item]}
                  </button>
                ))}
              </div>
            </Field>
            <Field label={t("Kategori")} htmlFor="budget-category">
              <ModernSelect
                id="budget-category"
                className="h-11"
                value={categoryId}
                ariaLabel={t("Kategori")}
                disabled={Boolean(editing)}
                onChange={setCategoryId}
                options={[
                  { value: "total", label: t("Semua pengeluaran") },
                  ...expenseCategories.map((category) => ({ value: category.id, label: category.name })),
                ]}
              />
            </Field>
            <Field
              label={`Batas ${BUDGET_PERIOD_LABELS[periodValue].toLowerCase()}`}
              htmlFor="budget-amount"
              hint={t("Contoh: 1.500.000 atau 1,5jt")}
            >
              <Input
                id="budget-amount"
                inputMode="decimal"
                value={amountInput}
                onChange={(event) => setAmountInput(formatMoneyInput(event.target.value))}
                placeholder="0"
                className="h-11 rounded-xl border-line bg-surface-2 px-3 text-base text-ink sm:text-sm"
              />
            </Field>
            <Field label={t("Peringatan (%)")} htmlFor="budget-warn" hint={t("1 sampai 100")}>
              <Input
                id="budget-warn"
                type="number"
                min={1}
                max={100}
                value={warnInput}
                onChange={(event) => setWarnInput(event.target.value)}
                className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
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
        title={t("Hapus anggaran?")}
        description={t("Transaksi tidak ikut terhapus.")}
        confirmLabel={t("Hapus anggaran")}
        onConfirm={() => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          setDeleteTarget(null);
          void (async () => {
            const result = await deleteBudget(id);
            if (result.ok) toast.success(result.message ?? "Anggaran dihapus.");
            else toast.error(result.error ?? "Anggaran gagal dihapus.");
          })();
        }}
      />
    </section>
  );
}
