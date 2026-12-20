"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  FileDown,
  FileSpreadsheet,
  FileText,
  Loader2,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Field, PageHeader, SegmentedControl, StatusBadge } from "@/components/controls";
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

type ExportFormat = "pdf" | "xlsx" | "csv";

function deltaText(current: number, previous: number, deltaPct: number | null): string {
  if (previous === 0 && current > 0) return "baru";
  if (deltaPct === null) return "—";
  if (deltaPct > 0) return `+${formatPercent(deltaPct)}`;
  if (deltaPct < 0) return `−${formatPercent(Math.abs(deltaPct))}`;
  return formatPercent(0);
}

export default function ReportsPage() {
  const { store, ready } = useStore();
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

  const isEmpty =
    store.transactions.length === 0 &&
    store.wallets.length === 0 &&
    store.assets.length === 0 &&
    store.portfolio_transactions.length === 0 &&
    store.saving_goals.length === 0;

  if (isEmpty) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Laporan"
          description="Pratinjau dan unduh laporan keuangan dalam format PDF, Excel, atau CSV."
        />
        <EmptyState
          icon={<FileText className="size-5" aria-hidden="true" />}
          title="Belum ada data untuk dilaporkan"
          description="Catat transaksi, dompet, aset, atau portofolio terlebih dahulu. Setelah itu laporan bulanan, tahunan, atau kustom dapat dipratinjau dan diunduh di sini."
          action={
            <Link
              href="/transactions"
              className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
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

  const runExport = async (format: ExportFormat) => {
    if (!resolved.ok || !report) return;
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
    if (store.profile.hide_balances) {
      setPendingFormat(format);
      return;
    }
    void runExport(format);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Laporan"
        description="Pratinjau laporan sebelum diunduh. Angka di laporan dihitung dengan mesin yang sama seperti yang tampil di aplikasi."
      />

      <section className="card-panel space-y-4 p-4 sm:p-5" aria-label="Pilih periode laporan">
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
              <select
                id="report-month"
                className="field-base h-10"
                value={monthKey}
                onChange={(event) => setMonthKey(event.target.value)}
              >
                {monthOptions.map((key) => (
                  <option key={key} value={key}>
                    {formatMonthYear(Number(key.slice(0, 4)), Number(key.slice(5, 7)))}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          {kind === "yearly" ? (
            <Field label="Tahun laporan" htmlFor="report-year">
              <select
                id="report-year"
                className="field-base h-10"
                value={year}
                onChange={(event) => setYear(Number(event.target.value))}
              >
                {yearOptions.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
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
              <Field label="Tanggal akhir" htmlFor="report-end" hint="Rentang kustom maksimal 5 tahun.">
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
        ) : (
          <p className="text-xs text-muted-foreground">
            Periode: <span className="font-medium text-ink">{resolved.period.label}</span> · Pembanding:{" "}
            <span className="font-medium text-ink">{resolved.period.comparisonLabel}</span>
          </p>
        )}
      </section>

      {resolved.ok && report ? (
        <>
          <section className="card-panel p-4 sm:p-5" aria-label="Unduh laporan">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-ink">Unduh laporan</h2>
                <p className="text-xs text-muted-foreground">
                  {report.transactions.length.toLocaleString("id-ID")} transaksi pada periode ini. Batas export{" "}
                  {formatNumber(MAX_REPORT_ROWS)} baris transaksi per file.
                </p>
                {store.profile.hide_balances ? (
                  <p className="flex items-center gap-1.5 text-xs text-warning">
                    <ShieldAlert className="size-3.5" aria-hidden="true" />
                    Mode privasi aktif: pratinjau disamarkan, tetapi file export berisi nominal asli setelah konfirmasi.
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  className="h-10 rounded-xl px-4"
                  disabled={exporting !== null || overLimit}
                  onClick={() => requestExport("pdf")}
                >
                  {exporting === "pdf" ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileText className="size-4" aria-hidden="true" />
                  )}
                  {exporting === "pdf" ? "Menyiapkan PDF..." : "Unduh PDF"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 rounded-xl border-line px-4"
                  disabled={exporting !== null || overLimit}
                  onClick={() => requestExport("xlsx")}
                >
                  {exporting === "xlsx" ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileSpreadsheet className="size-4" aria-hidden="true" />
                  )}
                  {exporting === "xlsx" ? "Menyiapkan Excel..." : "Unduh Excel (.xlsx)"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 rounded-xl border-line px-4"
                  disabled={exporting !== null || overLimit}
                  onClick={() => requestExport("csv")}
                >
                  {exporting === "csv" ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileDown className="size-4" aria-hidden="true" />
                  )}
                  {exporting === "csv" ? "Menyiapkan CSV..." : "Unduh CSV Transaksi"}
                </Button>
              </div>
            </div>
            {overLimit ? (
              <p
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                Periode ini berisi {formatNumber(rowCount)} transaksi, melebihi batas {formatNumber(MAX_REPORT_ROWS)}{" "}
                baris per file. Persempit rentang laporan (misalnya pilih bulanan) agar dapat diexport.
              </p>
            ) : null}
            {exportError ? (
              <p role="alert" className="mt-3 rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
                {exportError}
              </p>
            ) : null}
          </section>

          <section className="card-panel space-y-5 p-4 sm:p-5" aria-label="Pratinjau laporan">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-4">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-ink">Pratinjau {report.period.label}</h2>
                <p className="text-xs text-muted-foreground">
                  {report.user_name}
                  {report.is_demo ? " (data contoh)" : ""} · Dibuat {formatDateTimeID(report.generated_at)} · Zona waktu
                  Asia/Jakarta
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {report.is_demo ? <StatusBadge tone="info">Data contoh</StatusBadge> : null}
                <StatusBadge tone="neutral">
                  {formatDateID(report.period.start)} – {formatDateID(report.period.end)}
                </StatusBadge>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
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
                <p className="text-xs text-muted-foreground">Arus Kas Bersih</p>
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
                <p className="text-xs text-muted-foreground">Kekayaan Bersih</p>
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

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <h3 className="text-sm font-semibold text-ink">Pengeluaran per kategori</h3>
                {report.expense_categories.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line p-3 text-xs text-muted-foreground">
                    Tidak ada pengeluaran pada periode ini.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[360px] text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr className="border-b border-line">
                          <th className="py-2 pr-3 font-medium">Kategori</th>
                          <th className="py-2 pr-3 text-right font-medium">Nominal</th>
                          <th className="py-2 pr-3 text-right font-medium">Porsi</th>
                          <th className="py-2 text-right font-medium">vs pembanding</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.expense_categories.map((item) => (
                          <tr key={item.category_id} className="border-b border-line/60">
                            <td className="py-2 pr-3 text-ink">
                              {item.name}
                              {item.is_archived ? (
                                <span className="ml-1.5 text-muted-foreground">(arsip)</span>
                              ) : null}
                            </td>
                            <td className="py-2 pr-3 text-right">
                              <Money value={item.amount} />
                            </td>
                            <td className="tabular py-2 pr-3 text-right text-muted-foreground">
                              {formatPercent(item.pct)}
                            </td>
                            <td className="tabular py-2 text-right text-muted-foreground">
                              {deltaText(item.amount, item.previous_amount, item.delta_pct)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="min-w-0 space-y-2">
                <h3 className="text-sm font-semibold text-ink">Pemasukan per kategori</h3>
                {report.income_categories.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line p-3 text-xs text-muted-foreground">
                    Tidak ada pemasukan pada periode ini.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[360px] text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr className="border-b border-line">
                          <th className="py-2 pr-3 font-medium">Kategori</th>
                          <th className="py-2 pr-3 text-right font-medium">Nominal</th>
                          <th className="py-2 pr-3 text-right font-medium">Porsi</th>
                          <th className="py-2 text-right font-medium">vs pembanding</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.income_categories.map((item) => (
                          <tr key={item.category_id} className="border-b border-line/60">
                            <td className="py-2 pr-3 text-ink">
                              {item.name}
                              {item.is_archived ? (
                                <span className="ml-1.5 text-muted-foreground">(arsip)</span>
                              ) : null}
                            </td>
                            <td className="py-2 pr-3 text-right">
                              <Money value={item.amount} />
                            </td>
                            <td className="tabular py-2 pr-3 text-right text-muted-foreground">
                              {formatPercent(item.pct)}
                            </td>
                            <td className="tabular py-2 text-right text-muted-foreground">
                              {deltaText(item.amount, item.previous_amount, item.delta_pct)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {report.monthly.length > 1 ? (
              <div className="min-w-0 space-y-2">
                <h3 className="text-sm font-semibold text-ink">Ringkasan bulanan</h3>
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
                          <td className="py-2 pr-3 text-muted-foreground">{row.label}</td>
                          <td className="py-2 pr-3 text-right">
                            <Money value={row.income} />
                          </td>
                          <td className="py-2 pr-3 text-right">
                            <Money value={row.expense} />
                          </td>
                          <td className={cn("py-2 pr-3 text-right", row.net >= 0 ? "text-primary" : "text-danger")}>
                            <Money value={row.net} signed />
                          </td>
                          <td className="tabular py-2 text-right text-muted-foreground">
                            {row.saving_rate === null ? "N/A" : formatPercent(row.saving_rate)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <h3 className="text-sm font-semibold text-ink">Dompet aktif</h3>
                {report.wallets.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line p-3 text-xs text-muted-foreground">
                    Tidak ada dompet aktif.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[300px] text-left text-xs">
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
                            <td className="py-2 pr-3 text-ink">
                              {wallet.name}
                              {wallet.is_default ? (
                                <span className="ml-1.5 text-muted-foreground">(default)</span>
                              ) : null}
                            </td>
                            <td className="py-2 pr-3 text-muted-foreground">{wallet.type_label}</td>
                            <td className="py-2 text-right">
                              <Money value={wallet.balance} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="min-w-0 space-y-2">
                <h3 className="text-sm font-semibold text-ink">Aset non-kas</h3>
                {report.assets.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line p-3 text-xs text-muted-foreground">
                    Tidak ada aset non-kas tercatat.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[380px] text-left text-xs">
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
                            <td className="py-2 pr-3 text-ink">{asset.name}</td>
                            <td className="py-2 pr-3 text-muted-foreground">
                              {ASSET_CATEGORY_LABELS[asset.category as keyof typeof ASSET_CATEGORY_LABELS] ??
                                asset.category}
                            </td>
                            <td className="py-2 pr-3 text-right">
                              <Money value={asset.purchase_price} />
                            </td>
                            <td className="py-2 text-right">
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
              </div>

              <div className="min-w-0 space-y-2">
                <h3 className="text-sm font-semibold text-ink">Portofolio saham</h3>
                <p className="text-xs text-muted-foreground">
                  Nilai pasar <Money value={report.portfolio.market_value} className="font-medium text-ink" /> · Biaya{" "}
                  <Money value={report.portfolio.cost_basis} /> · Unrealized{" "}
                  <Money
                    value={report.portfolio.unrealized_pl}
                    signed
                    className={report.portfolio.unrealized_pl >= 0 ? "text-primary" : "text-danger"}
                  />{" "}
                  ({formatPercent(report.portfolio.unrealized_pl_pct)}) · Realized{" "}
                  <Money value={report.portfolio.realized_pl} signed /> · Dividen{" "}
                  <Money value={report.portfolio.dividends_total} /> · Total return{" "}
                  <Money value={report.portfolio.total_return} signed />
                </p>
                {report.portfolio.holdings.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line p-3 text-xs text-muted-foreground">
                    Tidak ada kepemilikan saham.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[440px] text-left text-xs">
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
                            <td className="py-2 pr-3 text-ink">{holding.symbol}</td>
                            <td className="tabular py-2 pr-3 text-right">{formatNumber(holding.lots)}</td>
                            <td className="py-2 pr-3 text-right">
                              <Money value={holding.avg_cost_per_share} />
                            </td>
                            <td className="py-2 pr-3 text-right">
                              <Money value={holding.market_value ?? 0} />
                            </td>
                            <td
                              className={cn(
                                "py-2 text-right",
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
              </div>

              <div className="min-w-0 space-y-2">
                <h3 className="text-sm font-semibold text-ink">Target tabungan</h3>
                {report.goals.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line p-3 text-xs text-muted-foreground">
                    Tidak ada target tabungan aktif.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[380px] text-left text-xs">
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
                            <td className="py-2 pr-3 text-ink">{goal.name}</td>
                            <td className="py-2 pr-3 text-right">
                              <Money value={goal.saved} />
                            </td>
                            <td className="py-2 pr-3 text-right">
                              <Money value={goal.target_amount} />
                            </td>
                            <td className="tabular py-2 pr-3 text-right">{formatPercent(goal.progress_pct)}</td>
                            <td className="py-2 text-right text-muted-foreground">{goal.status_label}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2 border-t border-line pt-4">
              <h3 className="text-sm font-semibold text-ink">Transaksi pada periode ini</h3>
              <p className="text-xs text-muted-foreground">
                {report.transactions.length.toLocaleString("id-ID")} transaksi. File CSV memuat seluruh transaksi pada
                periode ini dengan kolom tanggal, jenis, kategori, dompet, dompet tujuan, nominal, metode pembayaran, dan
                deskripsi.
              </p>
              {report.transactions.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-xs">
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
                          <td className="py-2 pr-3 text-muted-foreground">{formatDateID(datePart(tx.occurred_at))}</td>
                          <td className="py-2 pr-3 text-muted-foreground">
                            {tx.type === "income" ? "Pemasukan" : tx.type === "expense" ? "Pengeluaran" : "Transfer"}
                          </td>
                          <td className="max-w-[260px] truncate py-2 pr-3 text-ink">{tx.description}</td>
                          <td className="py-2 text-right">
                            <Money value={tx.amount} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-line p-3 text-xs text-muted-foreground">
                  Tidak ada transaksi pada periode ini. Laporan tetap dapat diunduh dengan catatan tersebut.
                </p>
              )}
              {report.transactions.length > 8 ? (
                <p className="text-xs text-muted-foreground">
                  Menampilkan 8 transaksi pertama dari {report.transactions.length.toLocaleString("id-ID")} transaksi.
                </p>
              ) : null}
            </div>
          </section>
        </>
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingFormat)}
        onOpenChange={(open) => !open && setPendingFormat(null)}
        title="Mode privasi aktif"
        description="File export akan berisi nominal asli, bukan Rp••••••. Siapa pun yang membuka file dapat melihat angka sebenarnya. Lanjutkan mengunduh?"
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
