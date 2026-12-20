import type { AppStore } from "../types";
import { resolveReportPeriod, type ReportPeriodInput, type ResolvedPeriod } from "./data";

export type ExportRequestResult =
  | { ok: true; store: AppStore; period: ResolvedPeriod }
  | { ok: false; error: string; status: number };

export async function readExportRequest(request: Request): Promise<ExportRequestResult> {
  let body: { store?: unknown; period?: unknown };
  try {
    body = (await request.json()) as { store?: unknown; period?: unknown };
  } catch {
    return { ok: false, error: "Format permintaan tidak valid.", status: 400 };
  }
  const store = body.store as AppStore | undefined;
  if (
    !store ||
    typeof store !== "object" ||
    !store.profile ||
    !Array.isArray(store.transactions) ||
    !Array.isArray(store.wallets) ||
    !Array.isArray(store.categories)
  ) {
    return { ok: false, error: "Data keuangan tidak ditemukan.", status: 400 };
  }
  const input = (body.period ?? {}) as ReportPeriodInput;
  if (!["monthly", "yearly", "custom"].includes(input.kind)) {
    return { ok: false, error: "Jenis laporan tidak valid.", status: 400 };
  }
  const resolved = resolveReportPeriod(input);
  if (!resolved.ok) return { ok: false, error: resolved.error, status: 400 };
  return { ok: true, store, period: resolved.period };
}
