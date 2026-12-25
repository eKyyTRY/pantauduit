import Link from "next/link";
import { redirect } from "next/navigation";
import { CircleAlert, Download, FileSpreadsheet, Filter } from "lucide-react";
import { getAdminContext, isMissingAdminSchemaError } from "@/lib/admin/auth";
import { loadAdminAuditLogs, type AdminAuditRow } from "@/lib/admin/data";
import { ADMIN_API_BASE, ADMIN_PANEL_PATH } from "@/lib/admin/path";
import { formatDateTimeID } from "@/lib/format";

export const dynamic = "force-dynamic";

const ACTION_LABEL: Record<string, string> = {
  "voucher.create": "Membuat voucher",
  "voucher.update": "Mengubah voucher",
  "voucher.activate": "Mengaktifkan voucher",
  "voucher.deactivate": "Menonaktifkan voucher",
  "user.suspend": "Menangguhkan pengguna",
  "user.unsuspend": "Mengaktifkan pengguna",
  "user.note_add": "Menambah catatan pengguna",
  "user.note_delete": "Menghapus catatan pengguna",
  "user.preview": "Membuka pratinjau pengguna",
  "subscription.extend": "Memperpanjang langganan",
  "subscription.set_plan": "Mengubah paket langganan",
  "subscription.revoke": "Mencabut langganan",
  "subscription.bulk_extend": "Perpanjangan massal langganan",
  "payment.sync": "Sinkronisasi pembayaran",
  "payment.mark_paid": "Menandai pesanan lunas",
  "payment.refund": "Refund pesanan",
  "notification.create": "Membuat notifikasi",
  "notification.update": "Mengubah notifikasi",
  "notification.activate": "Mengaktifkan notifikasi",
  "notification.deactivate": "Menonaktifkan notifikasi",
  "notification.resend": "Mengirim ulang notifikasi",
  "notification_template.create": "Membuat template notifikasi",
  "notification_template.update": "Mengubah template notifikasi",
  "notification_template.delete": "Menghapus template notifikasi",
  "flag.enable": "Mengaktifkan feature flag",
  "flag.disable": "Menonaktifkan feature flag",
  "admin.add": "Menambah admin",
  "admin.set_role": "Mengubah peran admin",
  "admin.activate": "Mengaktifkan admin",
  "admin.deactivate": "Menonaktifkan admin",
  "admin.remove": "Menghapus admin",
  "admin.mfa_require": "Mewajibkan 2FA admin",
  "admin.mfa_unrequire": "Mencabut kewajiban 2FA admin",
  "admin.mfa_enroll_started": "Memulai pendaftaran 2FA",
  "admin.mfa_verified": "Memverifikasi 2FA",
  "admin.mfa_unenroll": "Menonaktifkan 2FA",
  "revenue.export": "Ekspor laporan pendapatan",
  "audit.export": "Ekspor audit log",
};

const FILTER_ACTIONS = Object.keys(ACTION_LABEL).sort();

function detailSummary(details: Record<string, unknown>): string {
  const entries = Object.entries(details).filter(([, value]) => value !== null && value !== undefined && value !== "");
  if (entries.length === 0) return "—";
  return entries.map(([key, value]) => `${key}: ${typeof value === "string" ? value : JSON.stringify(value)}`).join(" · ");
}

function cleanParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0]?.trim() ?? "";
  return typeof value === "string" ? value.trim() : "";
}

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await getAdminContext();
  if (!context) redirect("/dashboard");
  const params = await searchParams;
  const action = cleanParam(params.action);
  const adminEmail = cleanParam(params.adminEmail);
  const targetId = cleanParam(params.targetId);
  const from = cleanParam(params.from);
  const to = cleanParam(params.to);

  const filters = {
    action: action || undefined,
    adminEmail: adminEmail || undefined,
    targetId: targetId || undefined,
    from: from ? `${from}T00:00:00` : undefined,
    to: to ? `${to}T23:59:59` : undefined,
    limit: 200,
  };

  let rows: AdminAuditRow[] = [];
  let errorMessage: string | null = null;
  try {
    rows = await loadAdminAuditLogs(context.admin, filters);
  } catch (error) {
    errorMessage = isMissingAdminSchemaError(error as { code?: string; message?: string } | null)
      ? "Fitur admin belum aktif. Jalankan migrasi Supabase terbaru."
      : "Audit log gagal dimuat. Coba muat ulang halaman.";
  }

  const exportParams = new URLSearchParams();
  exportParams.set("type", "audit");
  if (action) exportParams.set("action", action);
  if (adminEmail) exportParams.set("adminEmail", adminEmail);
  if (targetId) exportParams.set("targetId", targetId);
  if (from) exportParams.set("from", `${from}T00:00:00`);
  if (to) exportParams.set("to", `${to}T23:59:59`);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="page-title">Audit Log</h1>
          <p className="page-subtitle mt-1">
            Catatan permanen semua aksi admin. Entri tidak dapat diubah atau dihapus.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <a
            href={`${ADMIN_API_BASE}/export?${exportParams.toString()}&format=csv`}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-primary/50"
          >
            <Download className="size-3.5" aria-hidden="true" />
            CSV
          </a>
          <a
            href={`${ADMIN_API_BASE}/export?${exportParams.toString()}&format=xlsx`}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            <FileSpreadsheet className="size-3.5" aria-hidden="true" />
            Excel
          </a>
        </div>
      </div>

      <form method="get" action={`${ADMIN_PANEL_PATH}/audit`} className="card-panel grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="space-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5 font-medium">
            <Filter className="size-3.5" aria-hidden="true" />
            Aksi
          </span>
          <select name="action" defaultValue={action} className="field-base">
            <option value="">Semua aksi</option>
            {FILTER_ACTIONS.map((item) => (
              <option key={item} value={item}>
                {ACTION_LABEL[item] ?? item}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          <span className="font-medium">Email admin</span>
          <input
            name="adminEmail"
            defaultValue={adminEmail}
            placeholder="Cari email admin"
            maxLength={120}
            className="field-base"
          />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          <span className="font-medium">ID target</span>
          <input
            name="targetId"
            defaultValue={targetId}
            placeholder="ID pengguna / pesanan"
            maxLength={120}
            className="field-base"
          />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          <span className="font-medium">Dari tanggal</span>
          <input name="from" type="date" defaultValue={from} className="field-base" />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          <span className="font-medium">Sampai tanggal</span>
          <input name="to" type="date" defaultValue={to} className="field-base" />
        </label>
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-5">
          <button
            type="submit"
            className="inline-flex min-h-10 items-center justify-center rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            Terapkan filter
          </button>
          <Link
            href={`${ADMIN_PANEL_PATH}/audit`}
            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-line px-4 text-xs font-semibold text-ink transition-colors hover:border-primary/50"
          >
            Reset
          </Link>
          <span className="text-xs text-muted-foreground">{rows.length} entri ditampilkan</span>
        </div>
      </form>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{errorMessage}</p>
        </div>
      ) : rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">Tidak ada entri audit yang cocok dengan filter.</p>
      ) : (
        <div className="card-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-line bg-surface-2/60 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Waktu</th>
                  <th className="px-4 py-3 font-medium">Admin</th>
                  <th className="px-4 py-3 font-medium">Aksi</th>
                  <th className="px-4 py-3 font-medium">Target</th>
                  <th className="px-4 py-3 font-medium">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => (
                  <tr key={row.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                      {formatDateTimeID(row.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="max-w-[180px] truncate text-ink" title={row.adminEmail ?? undefined}>
                        {row.adminEmail ?? "-"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{ACTION_LABEL[row.action] ?? row.action}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-muted-foreground">{row.targetType ?? "—"}</p>
                      {row.targetId ? (
                        <p className="mt-0.5 max-w-[200px] truncate text-ink" title={row.targetId}>
                          {row.targetId}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <p className="max-w-[320px] break-words text-muted-foreground">{detailSummary(row.details)}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
