"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  Loader2,
  LockKeyhole,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog, Field, PageHeader, SegmentedControl, StatusBadge } from "@/components/controls";
import { FeatureLockedDialog, LockedFeaturePage } from "@/components/plan-gate";
import { featureMessage } from "@/lib/entitlements";
import { ModernSelect } from "@/components/modern-select";
import { Money } from "@/components/money";
import { EmptyState, PageSkeleton } from "@/components/states";
import { useStore } from "@/lib/store";
import {
  buildReportData,
  resolveReportPeriod,
  type ReportKind,
  type ReportPeriodInput,
} from "@/lib/export/data";
import { csvFilename, reportFilename } from "@/lib/export/filenames";
import {
  currentYearMonth,
  datePart,
  formatDateID,
  formatDateTimeID,
  formatMonthYear,
  formatNumber,
  formatPercent,
  shiftYearMonth,
  todayISO,
} from "@/lib/format";
import { ASSET_CATEGORY_LABELS, MAX_REPORT_ROWS } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

type ExportFormat = "pdf" | "xlsx" | "csv";

const EXPORT_OPTIONS: {
  format: ExportFormat;
  title: string;
  description: string;
  icon: typeof FileText;
}[] = [
  {
    format: "pdf",
    title: "PDF",
    description: "Laporan siap cetak dengan ringkasan dan tabel lengkap.",
    icon: FileText,
  },
  {
    format: "xlsx",
    title: "Excel",
    description: "Workbook multi-sheet dengan rumus total dan filter.",
    icon: FileSpreadsheet,
  },
  {
    format: "csv",
    title: "CSV",
    description: "Data transaksi mentah untuk diolah di tools lain.",
    icon: FileDown,
  },
];

function deltaText(current: number, previous: number, deltaPct: number | null): string {
  if (previous === 0 && current > 0) return "baru";
  if (deltaPct === null) return "-";
  if (deltaPct > 0) return `+${formatPercent(deltaPct)}`;
  if (deltaPct < 0) return `−${formatPercent(Math.abs(deltaPct))}`;
  return formatPercent(0);
}

function StepBadge({ step }: { step: number }) {
  return (
    <span
      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary"
      aria-hidden="true"
    >
      {step}
    </span>
  );
}

function PreviewCard({
  title,
  subtitle,
  children,
  className,
}: {
  title: string;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("card-panel min-w-0 p-4 sm:p-5", className)} aria-label={title}>
      <div className="mb-3 space-y-0.5">
        <h3 className="text-sm font-semibold tracking-tight text-ink">{title}</h3>
        {subtitle ? <p className="text-xs leading-relaxed text-muted-foreground">{subtitle}</p> : null}
      </div>
      {children}
    </section>
  );
}

export default function ReportsPage() {
  const { store, ready, entitlements } = useStore();
  const { t } = useI18n();
  const today = todayISO();
  const now = currentYearMonth();
  const currentKey = `${now.year}-${String(now.month).padStart(2, "0")}`;

  const [kind, setKind] = useState<ReportKind>("monthly");
  const [monthKey, setMonthKey] = useState(currentKey);
  const [year, setYear] = useState(now.year);
  const [customStart, setCustomStart] = useState(`${currentKey}-01`);
  const [customEnd, setCustomEnd] = useState(today);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [pendingFormat, setPendingFormat] = useState<ExportFormat | null>(null);
  const [lockedOpen, setLockedOpen] = useState(false);

  const monthOptions = useMemo(() => {
    const keys = new Set<string>();
    for (let i = 0; i < 36; i += 1) {
      const ym = shiftYearMonth(now.year, now.month, -i);
      keys.add(`${ym.year}-${String(ym.month).padStart(2, "0")}`);
    }
    for (const tx of store.transactions) keys.add(tx.occurred_at.slice(0, 7));
    for (const snapshot of store.net_worth_snapshots) keys.add(snapshot.snapshot_date.slice(0, 7));
    return Array.from(keys)
      .filter((key) => key <= currentKey)
      .sort()
      .reverse();
  }, [store.transactions, store.net_worth_snapshots, now.year, now.month, currentKey]);

  const yearOptions = useMemo(() => {
    const years = new Set<number>();
    for (let i = 0; i < 6; i += 1) years.add(now.year - i);
    for (const tx of store.transactions) years.add(Number(tx.occurred_at.slice(0, 4)));
    return Array.from(years)
      .filter((value) => value <= now.year)
      .sort((a, b) => b - a);
  }, [store.transactions, now.year]);

  const periodInput = useMemo<ReportPeriodInput>(() => {
    if (kind === "monthly") {
      return { kind, year: Number(monthKey.slice(0, 4)), month: Number(monthKey.slice(5, 7)) };
    }
    if (kind === "yearly") return { kind, year };
    return { kind, start: customStart, end: customEnd };
  }, [kind, monthKey, year, customStart, customEnd]);

  const resolved = useMemo(() => resolveReportPeriod(periodInput), [periodInput]);
  const report = useMemo(() => (resolved.ok ? buildReportData(store, resolved.period) : null), [resolved, store]);

  if (!ready) return <PageSkeleton />;

  if (!entitlements.reportDownloads) {
    return (
      <div className="space-y-5">
        <PageHeader title="Laporan" description="Susun, tinjau, dan unduh laporan keuangan dalam PDF, Excel, atau CSV." />
        <LockedFeaturePage
          title="Laporan terkunci"
          message={featureMessage(entitlements, "download laporan PDF, Excel, dan CSV")}
          entitlements={entitlements}
        />
      </div>
    );
  }

  const isEmpty =
    store.transactions.length === 0 &&
    store.wallets.length === 0 &&
    store.assets.length === 0 &&
    store.portfolio_transactions.length === 0 &&
    store.saving_goals.length === 0;

  if (isEmpty) {
    return (
      <div className="space-y-5">
        <PageHeader title="Laporan" description="Susun, tinjau, dan unduh laporan keuangan." />
        <EmptyState
          icon={<FileText className="size-5" aria-hidden="true" />}
          title="Belum ada data"
          action={
            <Link
              href="/transactions"
              className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover sm:h-10"
            >
              Ke halaman Transaksi
            </Link>
          }
          className="py-14"
        />
      </div>
    );
  }

  const rowCount = report?.transactions.length ?? 0;
  const overLimit = rowCount > MAX_REPORT_ROWS;

  const lockedMessage = featureMessage(entitlements, "download laporan PDF, Excel, dan CSV");

  const runExport = async (format: ExportFormat) => {
    if (!resolved.ok || !report) return;
    if (!entitlements.reportDownloads) {
      setLockedOpen(true);
      return;
    }
    if (overLimit) {
      setExportError(
        `Periode ini berisi ${formatNumber(rowCount)} transaksi, melebihi batas ${formatNumber(MAX_REPORT_ROWS)} baris per file. Persempit rentang laporan lalu coba lagi.`,
      );
      return;
    }
    setExporting(format);
    setExportError(null);
    try {
      const exportStore = {
        ...store,
        transactions: store.transactions.map((tx) => ({
          ...tx,
          receipt_data_url: null,
          receipt_name: null,
        })),
      };
      const response = await fetch(`/api/export/${format}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store: exportStore, period: periodInput }),
      });
      if (!response.ok) {
        if (response.status === 403) {
          setLockedOpen(true);
          return;
        }
        let message = "Export gagal. Coba lagi beberapa saat.";
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload?.error) message = payload.error;
        } catch {
          // Bukan JSON.
        }
        setExportError(message);
        return;
      }
      const blob = await response.blob();
      const filename =
        format === "csv" ? csvFilename(resolved.period) : reportFilename(resolved.period, format);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success(`File ${filename} diunduh.`);
    } catch {
      setExportError("Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.");
    } finally {
      setExporting(null);
    }
  };

  const requestExport = (format: ExportFormat) => {
    if (!entitlements.reportDownloads) {
      setLockedOpen(true);
      return;
    }
    if (store.profile.hide_balances) {
      setPendingFormat(format);
      return;
    }
    void runExport(format);
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Laporan" description="Susun, tinjau, dan unduh laporan keuangan dalam PDF, Excel, atau CSV." />

      <section className="card-panel space-y-4 p-4 sm:p-5" aria-label="Pilih periode laporan">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <StepBadge step={1} />
            <div className="space-y-0.5">
              <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Pilih periode")}</h2>
              <p className="text-xs text-muted-foreground">Tentukan rentang waktu yang ingin ditinjau dan diunduh.</p>
            </div>
          </div>
          {resolved.ok ? (
            <StatusBadge tone="info">
              {resolved.period.label}
            </StatusBadge>
          ) : null}
        </div>
        <SegmentedControl
          ariaLabel="Jenis laporan"
          value={kind}
          onChange={(next) => {
            setKind(next);
            setExportError(null);
          }}
          options={[
            { value: "monthly", label: "Bulanan" },
            { value: "yearly", label: "Tahunan" },
            { value: "custom", label: "Rentang Kustom" },
          ]}
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {kind === "monthly" ? (
            <Field label="Bulan laporan" htmlFor="report-month">
              <ModernSelect
                id="report-month"
                className="h-10"
                value={monthKey}
                ariaLabel="Bulan laporan"
                onChange={setMonthKey}
                options={monthOptions.map((key) => ({
                  value: key,
                  label: formatMonthYear(Number(key.slice(0, 4)), Number(key.slice(5, 7))),
                }))}
              />
            </Field>
          ) : null}
          {kind === "yearly" ? (
            <Field label="Tahun laporan" htmlFor="report-year">
              <ModernSelect
                id="report-year"
                className="h-10"
                value={String(year)}
                ariaLabel="Tahun laporan"
                onChange={(next) => setYear(Number(next))}
                options={yearOptions.map((value) => ({ value: String(value), label: String(value) }))}
              />
            </Field>
          ) : null}
          {kind === "custom" ? (
            <>
              <Field label="Tanggal mulai" htmlFor="report-start">
                <input
                  id="report-start"
                  type="date"
                  className="field-base h-10"
                  value={customStart}
                  max={today}
                  onChange={(event) => setCustomStart(event.target.value)}
                />
              </Field>
              <Field label="Tanggal akhir" htmlFor="report-end">
                <input
                  id="report-end"
                  type="date"
                  className="field-base h-10"
                  value={customEnd}
                  max={today}
                  onChange={(event) => setCustomEnd(event.target.value)}
                />
              </Field>
            </>
          ) : null}
        </div>
        {!resolved.ok ? (
          <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
            {resolved.error}
          </p>
        ) : null}
      </section>

      {resolved.ok && report ? (
        <>
          <section className="card-panel space-y-4 p-4 sm:p-5" aria-label="Unduh laporan">
            <div className="flex items-start gap-3">
              <StepBadge step={2} />
              <div className="space-y-0.5">
                <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Unduh laporan")}</h2>
                <p className="text-xs text-muted-foreground">
                  {t("Pilih format file yang diinginkan. Periode ini berisi")}{" "}
                  <span className="tabular font-medium text-ink">{report.transactions.length.toLocaleString("id-ID")}</span>{" "}
                  {t("transaksi · maks")} {formatNumber(MAX_REPORT_ROWS)} {t("baris per file.")}
                </p>
              </div>
            </div>

            {store.profile.hide_balances ? (
              <p className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
                <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t("Mode privasi aktif di layar. File laporan tetap berisi nominal asli.")}
              </p>
            ) : null}

            <div className="grid gap-3 md:grid-cols-3">
              {EXPORT_OPTIONS.map((option) => {
                const Icon = option.icon;
                const busy = exporting === option.format;
                return (
                  <button
                    key={option.format}
                    type="button"
                    disabled={exporting !== null || overLimit}
                    aria-disabled={!entitlements.reportDownloads || undefined}
                    onClick={() => requestExport(option.format)}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface-2/40 text-left transition-all hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-[0_18px_40px_-24px_var(--primary)] disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0 disabled:hover:border-line disabled:hover:shadow-none"
                  >
                    <span className="flex flex-col gap-2 p-4 pb-3">
                      <span className="flex size-11 items-center justify-center rounded-xl bg-primary/12 text-primary transition-colors group-hover:bg-primary/20">
                        {busy ? (
                          <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Icon className="size-5" aria-hidden="true" />
                        )}
                      </span>
                      <span className="text-base font-semibold text-ink">{option.title}</span>
                      <span className="text-xs leading-relaxed text-muted-foreground">{option.description}</span>
                    </span>
                    <span
                      className={cn(
                        "mt-auto flex items-center justify-center gap-2 border-t border-line/70 px-4 py-3 text-sm font-semibold transition-colors",
                        entitlements.reportDownloads
                          ? "bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground"
                          : "bg-surface-2/60 text-muted-foreground group-hover:bg-surface-3 group-hover:text-ink",
                      )}
                    >
                      {busy ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      ) : entitlements.reportDownloads ? (
                        <Download className="size-4" aria-hidden="true" />
                      ) : (
                        <LockKeyhole className="size-4" aria-hidden="true" />
                      )}
                      {busy
                        ? t("Menyiapkan file...")
                        : entitlements.reportDownloads
                          ? `${t("Unduh")} ${option.title}`
                          : `${option.title} · Terkunci`}
                    </span>
                  </button>
                );
              })}
            </div>

            {overLimit ? (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {formatNumber(rowCount)} transaksi melebihi batas {formatNumber(MAX_REPORT_ROWS)}. Persempit periode.
              </p>
            ) : null}
            {exportError ? (
              <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
                {exportError}
              </p>
            ) : null}
          </section>

          <section className="space-y-4" aria-label="Pratinjau laporan">
            <div className="card-panel space-y-4 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <StepBadge step={3} />
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Pratinjau laporan")}</h2>
                    <p className="text-xs text-muted-foreground">
                      {report.user_name}
                      {report.is_demo ? " (data contoh)" : ""} · dibuat {formatDateTimeID(report.generated_at)}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {report.is_demo ? <StatusBadge tone="info">Data contoh</StatusBadge> : null}
                  <StatusBadge tone="neutral">
                    {formatDateID(report.period.start)} – {formatDateID(report.period.end)}
                  </StatusBadge>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                <div className="rounded-2xl border border-line bg-surface-2/40 p-4">
                  <p className="text-xs text-muted-foreground">Pemasukan</p>
                  <p className="tabular mt-1 text-xl font-bold text-ink">
                    <Money value={report.summary.income} />
                  </p>
                  <p className="tabular mt-1 text-xs text-muted-foreground">
                    {deltaText(report.summary.income, report.summary.previous_income, report.summary.income_delta_pct)} vs{" "}
                    {report.period.comparisonLabel}
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-surface-2/40 p-4">
                  <p className="text-xs text-muted-foreground">Pengeluaran</p>
                  <p className="tabular mt-1 text-xl font-bold text-ink">
                    <Money value={report.summary.expense} />
                  </p>
                  <p className="tabular mt-1 text-xs text-muted-foreground">
                    {deltaText(report.summary.expense, report.summary.previous_expense, report.summary.expense_delta_pct)}{" "}
                    vs {report.period.comparisonLabel}
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-surface-2/40 p-4">
                  <p className="text-xs text-muted-foreground">Arus kas</p>
                  <p
                    className={cn(
                      "tabular mt-1 text-xl font-bold",
                      report.summary.net >= 0 ? "text-primary" : "text-danger",
                    )}
                  >
                    <Money value={report.summary.net} signed />
                  </p>
                  <p className="tabular mt-1 text-xs text-muted-foreground">
                    Saving rate{" "}
                    {report.summary.saving_rate === null ? "N/A" : formatPercent(report.summary.saving_rate)}
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-surface-2/40 p-4">
                  <p className="text-xs text-muted-foreground">Kekayaan bersih</p>
                  <p className="tabular mt-1 text-xl font-bold text-ink">
                    <Money value={report.summary.net_worth} />
                  </p>
                  <p className="tabular mt-1 text-xs text-muted-foreground">
                    Dompet <Money value={report.summary.wallets_total} /> · Aset{" "}
                    <Money value={report.summary.assets_total} /> · Saham{" "}
                    <Money value={report.summary.portfolio_market_value} />
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-surface-2/40 p-4">
                  <p className="text-xs text-muted-foreground">Aktivitas</p>
                  <p className="tabular mt-1 text-xl font-bold text-ink">
                    {report.summary.transaction_count.toLocaleString("id-ID")}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    transaksi · {report.summary.transfer_count} transfer
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <PreviewCard title="Pengeluaran per kategori">
                {report.expense_categories.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line p-4 text-xs text-muted-foreground">
                    Tidak ada pengeluaran pada periode ini.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[320px] text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr className="border-b border-line">
                          <th className="py-2 pr-3 font-medium">Kategori</th>
                          <th className="py-2 pr-3 text-right font-medium">Nominal</th>
                          <th className="py-2 text-right font-medium">Porsi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.expense_categories.map((item) => (
                          <tr key={item.category_id} className="border-b border-line/60">
                            <td className="py-2.5 pr-3 text-ink">
                              {item.name}
                              {item.is_archived ? (
                                <span className="ml-1.5 text-muted-foreground">(arsip)</span>
                              ) : null}
                            </td>
                            <td className="py-2.5 pr-3 text-right">
                              <Money value={item.amount} />
                            </td>
                            <td className="tabular py-2.5 text-right text-muted-foreground">
                              {formatPercent(item.pct)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </PreviewCard>

              <PreviewCard title="Pemasukan per kategori">
                {report.income_categories.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line p-4 text-xs text-muted-foreground">
                    Tidak ada pemasukan pada periode ini.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[320px] text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr className="border-b border-line">
                          <th className="py-2 pr-3 font-medium">Kategori</th>
                          <th className="py-2 pr-3 text-right font-medium">Nominal</th>
                          <th className="py-2 text-right font-medium">Porsi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.income_categories.map((item) => (
                          <tr key={item.category_id} className="border-b border-line/60">
                            <td className="py-2.5 pr-3 text-ink">
                              {item.name}
                              {item.is_archived ? (
                                <span className="ml-1.5 text-muted-foreground">(arsip)</span>
                              ) : null}
                            </td>
                            <td className="py-2.5 pr-3 text-right">
                              <Money value={item.amount} />
                            </td>
                            <td className="tabular py-2.5 text-right text-muted-foreground">
                              {formatPercent(item.pct)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </PreviewCard>
            </div>

            {report.monthly.length > 1 ? (
              <PreviewCard title="Ringkasan bulanan">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-xs">
                    <thead className="text-muted-foreground">
                      <tr className="border-b border-line">
                        <th className="py-2 pr-3 font-medium">Bulan</th>
                        <th className="py-2 pr-3 text-right font-medium">Pemasukan</th>
                        <th className="py-2 pr-3 text-right font-medium">Pengeluaran</th>
                        <th className="py-2 pr-3 text-right font-medium">Arus kas</th>
                        <th className="py-2 text-right font-medium">Saving rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.monthly.map((row) => (
                        <tr key={`${row.year}-${row.month}`} className="border-b border-line/60">
                          <td className="py-2.5 pr-3 text-muted-foreground">{row.label}</td>
                          <td className="py-2.5 pr-3 text-right">
                            <Money value={row.income} />
                          </td>
                          <td className="py-2.5 pr-3 text-right">
                            <Money value={row.expense} />
                          </td>
                          <td className={cn("py-2.5 pr-3 text-right", row.net >= 0 ? "text-primary" : "text-danger")}>
                            <Money value={row.net} signed />
                          </td>
                          <td className="tabular py-2.5 text-right text-muted-foreground">
                            {row.saving_rate === null ? "N/A" : formatPercent(row.saving_rate)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </PreviewCard>
            ) : null}

            <div className="grid gap-4 lg:grid-cols-2">
              <PreviewCard title="Dompet aktif">
                {report.wallets.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line p-4 text-xs text-muted-foreground">
                    Tidak ada dompet aktif.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[320px] text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr className="border-b border-line">
                          <th className="py-2 pr-3 font-medium">Dompet</th>
                          <th className="py-2 pr-3 font-medium">Jenis</th>
                          <th className="py-2 text-right font-medium">Saldo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.wallets.map((wallet) => (
                          <tr key={wallet.name} className="border-b border-line/60">
                            <td className="py-2.5 pr-3 text-ink">
                              {wallet.name}
                              {wallet.is_default ? (
                                <span className="ml-1.5 text-muted-foreground">(default)</span>
                              ) : null}
                            </td>
                            <td className="py-2.5 pr-3 text-muted-foreground">{wallet.type_label}</td>
                            <td className="py-2.5 text-right">
                              <Money value={wallet.balance} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </PreviewCard>

              <PreviewCard title="Aset non-kas">
                {report.assets.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line p-4 text-xs text-muted-foreground">
                    Tidak ada aset non-kas tercatat.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[400px] text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr className="border-b border-line">
                          <th className="py-2 pr-3 font-medium">Aset</th>
                          <th className="py-2 pr-3 font-medium">Kategori</th>
                          <th className="py-2 pr-3 text-right font-medium">Perolehan</th>
                          <th className="py-2 text-right font-medium">Nilai saat ini</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.assets.map((asset) => (
                          <tr key={asset.name} className="border-b border-line/60">
                            <td className="py-2.5 pr-3 text-ink">{asset.name}</td>
                            <td className="py-2.5 pr-3 text-muted-foreground">
                              {ASSET_CATEGORY_LABELS[asset.category as keyof typeof ASSET_CATEGORY_LABELS] ??
                                asset.category}
                            </td>
                            <td className="py-2.5 pr-3 text-right">
                              <Money value={asset.purchase_price} />
                            </td>
                            <td className="py-2.5 text-right">
                              {asset.current_value !== null ? (
                                <Money value={asset.current_value} />
                              ) : (
                                <span className="text-warning">Belum divaluasi</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </PreviewCard>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <PreviewCard
                title="Portofolio saham"
                subtitle={
                  <>
                    Nilai pasar <Money value={report.portfolio.market_value} className="font-medium text-ink" /> ·
                    Biaya <Money value={report.portfolio.cost_basis} /> · Unrealized{" "}
                    <Money
                      value={report.portfolio.unrealized_pl}
                      signed
                      className={report.portfolio.unrealized_pl >= 0 ? "text-primary" : "text-danger"}
                    />{" "}
                    ({formatPercent(report.portfolio.unrealized_pl_pct)}) · Realized{" "}
                    <Money value={report.portfolio.realized_pl} signed /> · Dividen{" "}
                    <Money value={report.portfolio.dividends_total} /> · Total return{" "}
                    <Money value={report.portfolio.total_return} signed />
                  </>
                }
              >
                {report.portfolio.holdings.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line p-4 text-xs text-muted-foreground">
                    Tidak ada saham.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[460px] text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr className="border-b border-line">
                          <th className="py-2 pr-3 font-medium">Saham</th>
                          <th className="py-2 pr-3 text-right font-medium">Lots</th>
                          <th className="py-2 pr-3 text-right font-medium">Avg cost</th>
                          <th className="py-2 pr-3 text-right font-medium">Nilai pasar</th>
                          <th className="py-2 text-right font-medium">Unrealized P/L</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.portfolio.holdings.map((holding) => (
                          <tr key={holding.symbol} className="border-b border-line/60">
                            <td className="py-2.5 pr-3 font-medium text-ink">{holding.symbol}</td>
                            <td className="tabular py-2.5 pr-3 text-right">{formatNumber(holding.lots)}</td>
                            <td className="py-2.5 pr-3 text-right">
                              <Money value={holding.avg_cost_per_share} />
                            </td>
                            <td className="py-2.5 pr-3 text-right">
                              <Money value={holding.market_value ?? 0} />
                            </td>
                            <td
                              className={cn(
                                "py-2.5 text-right",
                                (holding.unrealized_pl ?? 0) >= 0 ? "text-primary" : "text-danger",
                              )}
                            >
                              <Money value={holding.unrealized_pl ?? 0} signed />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </PreviewCard>

              <PreviewCard title="Target tabungan">
                {report.goals.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line p-4 text-xs text-muted-foreground">
                    Tidak ada target.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[400px] text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr className="border-b border-line">
                          <th className="py-2 pr-3 font-medium">Target</th>
                          <th className="py-2 pr-3 text-right font-medium">Terkumpul</th>
                          <th className="py-2 pr-3 text-right font-medium">Target</th>
                          <th className="py-2 pr-3 text-right font-medium">Progres</th>
                          <th className="py-2 text-right font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.goals.map((goal) => (
                          <tr key={goal.name} className="border-b border-line/60">
                            <td className="py-2.5 pr-3 text-ink">{goal.name}</td>
                            <td className="py-2.5 pr-3 text-right">
                              <Money value={goal.saved} />
                            </td>
                            <td className="py-2.5 pr-3 text-right">
                              <Money value={goal.target_amount} />
                            </td>
                            <td className="tabular py-2.5 pr-3 text-right">{formatPercent(goal.progress_pct)}</td>
                            <td className="py-2.5 text-right text-muted-foreground">{goal.status_label}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </PreviewCard>
            </div>

            <PreviewCard
              title={`Transaksi · ${report.transactions.length.toLocaleString("id-ID")}`}
              subtitle={
                report.transactions.length > 8
                  ? `Menampilkan 8 dari ${report.transactions.length.toLocaleString("id-ID")} transaksi.`
                  : undefined
              }
            >
              {report.transactions.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px] text-left text-xs">
                    <thead className="text-muted-foreground">
                      <tr className="border-b border-line">
                        <th className="py-2 pr-3 font-medium">Tanggal</th>
                        <th className="py-2 pr-3 font-medium">Jenis</th>
                        <th className="py-2 pr-3 font-medium">Deskripsi</th>
                        <th className="py-2 text-right font-medium">Nominal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.transactions.slice(0, 8).map((tx) => (
                        <tr key={tx.id} className="border-b border-line/60">
                          <td className="py-2.5 pr-3 text-muted-foreground">{formatDateID(datePart(tx.occurred_at))}</td>
                          <td className="py-2.5 pr-3 text-muted-foreground">
                            {tx.type === "income" ? "Pemasukan" : tx.type === "expense" ? "Pengeluaran" : "Transfer"}
                          </td>
                          <td className="max-w-[260px] truncate py-2.5 pr-3 text-ink">{tx.description}</td>
                          <td className="py-2.5 text-right">
                            <Money value={tx.amount} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-line p-4 text-xs text-muted-foreground">
                  Tidak ada transaksi.
                </p>
              )}
            </PreviewCard>
          </section>
        </>
      ) : null}

      <FeatureLockedDialog
        open={lockedOpen}
        onOpenChange={setLockedOpen}
        message={lockedMessage}
        entitlements={entitlements}
        title="Unduhan laporan terkunci"
      />

      <ConfirmDialog
        open={Boolean(pendingFormat)}
        onOpenChange={(open) => !open && setPendingFormat(null)}
        title="Mode privasi aktif"
        description="File berisi nominal asli."
        confirmLabel="Ya, unduh file"
        cancelLabel="Batal"
        destructive={false}
        onConfirm={() => {
          if (pendingFormat) void runExport(pendingFormat);
        }}
      />
    </div>
  );
}
