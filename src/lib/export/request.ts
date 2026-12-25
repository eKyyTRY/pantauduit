import type { AppStore } from "../types";
import { readJsonLimited, requireRouteAuth, routeClientKey } from "@/lib/api/guard";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { getPlanInfoForUser } from "@/lib/subscriptions";
import { featureMessage } from "@/lib/entitlements";
import { resolveReportPeriod, type ReportPeriodInput, type ResolvedPeriod } from "./data";

export type ExportRequestResult =
  | { ok: true; store: AppStore; period: ResolvedPeriod }
  | { ok: false; error: string; status: number };

const MAX_EXPORT_BODY_BYTES = 8 * 1024 * 1024;

export async function readExportRequest(request: Request): Promise<ExportRequestResult> {
  const auth = await requireRouteAuth();
  if (!auth.ok) {
    const payload = (await auth.response.json().catch(() => null)) as { error?: string } | null;
    return { ok: false, error: payload?.error ?? "Sesi Anda sudah berakhir.", status: 401 };
  }
  if (!auth.local) {
    const { entitlements } = await getPlanInfoForUser(auth.supabase, auth.user?.id ?? null);
    if (!entitlements.reportDownloads) {
      return {
        ok: false,
        error: featureMessage(entitlements, "download laporan PDF, Excel, dan CSV"),
        status: 403,
      };
    }
  }
  const limit = checkRateLimit(`export:${routeClientKey(auth, request)}`, 30, 60_000);
  if (!limit.allowed) {
    return { ok: false, error: "Terlalu banyak permintaan ekspor. Tunggu beberapa detik.", status: 429 };
  }
  const parsedBody = await readJsonLimited<{ store?: unknown; period?: unknown }>(
    request,
    MAX_EXPORT_BODY_BYTES,
  );
  if (!parsedBody.ok) {
    const payload = (await parsedBody.response.json().catch(() => null)) as { error?: string } | null;
    return {
      ok: false,
      error: payload?.error ?? "Format permintaan tidak valid.",
      status: parsedBody.response.status,
    };
  }
  const body = parsedBody.data;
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
