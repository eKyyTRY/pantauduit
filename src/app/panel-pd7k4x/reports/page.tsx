import { redirect } from "next/navigation";
import { CircleAlert, Download, FileSpreadsheet, TrendingUp } from "lucide-react";
import { getAdminContext, isMissingAdminSchemaError } from "@/lib/admin/auth";
import { loadAdminRevenueReport, type AdminRevenueReport } from "@/lib/admin/data";
import { ADMIN_API_BASE } from "@/lib/admin/path";
import { PLAN_NAMES, type PlanCode } from "@/lib/entitlements";
import { formatRupiah } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  const context = await getAdminContext();
  if (!context) redirect("/dashboard");

  let report: AdminRevenueReport | null = null;
  let errorMessage: string | null = null;
  try {
    report = await loadAdminRevenueReport(context.admin, 12);
  } catch (error) {
    errorMessage = isMissingAdminSchemaError(error as { code?: string; message?: string } | null)
      ? "Fitur laporan belum aktif. Jalankan migrasi Supabase terbaru."
      : "Laporan pendapatan gagal dimuat. Coba muat ulang halaman.";
  }

  if (!report) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="page-title">Laporan pendapatan</h1>
          <p className="page-subtitle mt-1">Ringkasan pendapatan, diskon, refund, dan transaksi gagal.</p>
        </div>
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{errorMessage}</p>
        </div>
      </div>
    );
  }

  const maxRevenue = Math.max(1, ...report.months.map((month) => month.revenue));
  const cards = [
    { label: "Total pendapatan 12 bulan", value: formatRupiah(report.totalRevenue) },
    { label: "Order lunas", value: String(report.totalPaidOrders) },
    { label: "Total diskon voucher", value: formatRupiah(report.totalDiscount) },
    { label: "Total refund", value: formatRupiah(report.totalRefunded) },
    { label: "Order refund", value: String(report.refundedOrders) },
    { label: "Order gagal", value: String(report.failedOrders) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="page-title">Laporan pendapatan</h1>
          <p className="page-subtitle mt-1">
            Pendapatan bersih dari pesanan lunas 12 bulan terakhir, dikurangi refund. Waktu memakai zona Asia/Jakarta.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <a
            href={`${ADMIN_API_BASE}/export?type=revenue&format=csv`}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-primary/50"
          >
            <Download className="size-3.5" aria-hidden="true" />
            CSV
          </a>
          <a
            href={`${ADMIN_API_BASE}/export?type=revenue&format=xlsx`}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            <FileSpreadsheet className="size-3.5" aria-hidden="true" />
            Excel
          </a>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <div key={card.label} className="card-panel p-4">
            <p className="text-xs font-medium text-muted-foreground">{card.label}</p>
            <p className="tabular mt-2 text-2xl font-bold tracking-tight text-ink">{card.value}</p>
          </div>
        ))}
      </div>

      <section className="card-panel p-4 sm:p-5" aria-labelledby="revenue-chart-title">
        <div className="flex items-center justify-between gap-2">
          <h2 id="revenue-chart-title" className="flex items-center gap-2 text-sm font-semibold text-ink">
            <TrendingUp className="size-4 text-primary" aria-hidden="true" />
            Pendapatan per bulan
          </h2>
          <span className="text-xs text-muted-foreground">12 bulan terakhir</span>
        </div>
        <div className="mt-5 overflow-x-auto">
          <div className="flex min-w-[640px] items-end gap-3" role="img" aria-label="Grafik batang pendapatan bulanan">
            {report.months.map((month) => {
              const height = month.revenue > 0 ? Math.max(4, Math.round((month.revenue / maxRevenue) * 160)) : 2;
              return (
                <div key={month.month} className="flex flex-1 flex-col items-center gap-2">
                  <span className="tabular text-xs font-medium text-ink">
                    {month.revenue > 0 ? formatRupiah(month.revenue) : "—"}
                  </span>
                  <div className="flex h-40 w-full items-end justify-center">
                    <div
                      className="w-full max-w-10 rounded-t-lg bg-primary/80"
                      style={{ height: `${height}px` }}
                      title={`${month.label}: ${formatRupiah(month.revenue)}`}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground">{month.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card-panel p-4 sm:p-5" aria-labelledby="revenue-by-plan-title">
          <h2 id="revenue-by-plan-title" className="text-sm font-semibold text-ink">
            Pendapatan per paket
          </h2>
          <ul className="mt-4 space-y-3">
            {Object.entries(report.byPlan).map(([plan, amount]) => {
              const total = Math.max(1, report.totalRevenue);
              const percent = Math.round((amount / total) * 100);
              return (
                <li key={plan}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-ink">{PLAN_NAMES[plan as PlanCode] ?? plan}</span>
                    <span className="tabular text-muted-foreground">
                      {formatRupiah(amount)} · {percent}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="card-panel p-4 sm:p-5" aria-labelledby="revenue-monthly-table-title">
          <h2 id="revenue-monthly-table-title" className="text-sm font-semibold text-ink">
            Rincian bulanan
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-xs">
              <thead className="border-b border-line text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3 font-medium">Bulan</th>
                  <th className="py-2 pr-3 text-right font-medium">Pendapatan</th>
                  <th className="py-2 pr-3 text-right font-medium">Order</th>
                  <th className="py-2 text-right font-medium">Refund</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {[...report.months].reverse().map((month) => (
                  <tr key={month.month}>
                    <td className="py-2 pr-3 font-medium text-ink">{month.label}</td>
                    <td className="tabular py-2 pr-3 text-right text-ink">{formatRupiah(month.revenue)}</td>
                    <td className="tabular py-2 pr-3 text-right text-muted-foreground">{month.paidOrders}</td>
                    <td className="tabular py-2 text-right text-muted-foreground">
                      {month.refundedOrders > 0 ? formatRupiah(month.refundedAmount) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
