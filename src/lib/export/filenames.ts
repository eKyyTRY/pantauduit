import type { ResolvedPeriod } from "./data";

export function reportFilename(period: ResolvedPeriod, extension: "pdf" | "xlsx"): string {
  const kindLabel = period.kind === "monthly" ? "Bulanan" : period.kind === "yearly" ? "Tahunan" : "Kustom";
  return `PantauDuit_Laporan_${kindLabel}_${period.fileKey}.${extension}`;
}

export function csvFilename(period: ResolvedPeriod): string {
  return `PantauDuit_Transaksi_${period.start}_${period.end}.csv`;
}

export function contentTypeFor(extension: "pdf" | "xlsx" | "csv"): string {
  if (extension === "pdf") return "application/pdf";
  if (extension === "xlsx") return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  return "text/csv; charset=utf-8";
}
