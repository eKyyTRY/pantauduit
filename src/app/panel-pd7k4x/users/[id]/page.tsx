import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CircleAlert, ShieldCheck } from "lucide-react";
import { StatusBadge, type StatusTone } from "@/components/controls";
import { AdminUserDetailClient } from "@/components/admin/admin-user-detail-client";
import { getAdminContext, isMissingAdminSchemaError, writeAdminAudit } from "@/lib/admin/auth";
import { loadAdminUserDetail, type AdminUserDetailData } from "@/lib/admin/data";
import { ADMIN_PANEL_PATH } from "@/lib/admin/path";
import { PLAN_NAMES, type PlanCode } from "@/lib/entitlements";
import { formatDateID, formatDateTimeID, formatRupiah } from "@/lib/format";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PAYMENT_TONE: Record<string, StatusTone> = {
  paid: "success",
  pending: "warning",
  failed: "danger",
  canceled: "neutral",
  expired: "neutral",
  refunded: "info",
};

const PAYMENT_LABEL: Record<string, string> = {
  paid: "Lunas",
  pending: "Menunggu",
  failed: "Gagal",
  canceled: "Dibatalkan",
  expired: "Kedaluwarsa",
  refunded: "Refund",
};

export default async function AdminUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const context = await getAdminContext();
  if (!context) redirect("/dashboard");
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  let detail: AdminUserDetailData | null = null;
  let errorMessage: string | null = null;
  try {
    detail = await loadAdminUserDetail(context.admin, id);
  } catch (error) {
    errorMessage = isMissingAdminSchemaError(error as { code?: string; message?: string } | null)
      ? "Fitur admin belum aktif. Jalankan migrasi Supabase terbaru."
      : "Detail pengguna gagal dimuat. Coba muat ulang halaman.";
  }
  if (!detail && !errorMessage) notFound();
  if (detail) {
    await writeAdminAudit(context.admin, context.user, {
      action: "user.preview",
      targetType: "user",
      targetId: id,
      details: { read_only: true },
    });
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Link
          href={`${ADMIN_PANEL_PATH}/users`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Kembali ke daftar pengguna
        </Link>
        <div>
          <h1 className="page-title">Detail pengguna</h1>
          <p className="page-subtitle mt-1">
            Pratinjau akun mode baca. Data keuangan pribadi pengguna tidak ditampilkan. Setiap pembukaan tercatat di
            audit log.
          </p>
        </div>
      </div>

      {errorMessage || !detail ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{errorMessage ?? "Pengguna tidak ditemukan."}</p>
        </div>
      ) : (
        <>
          <section className="card-panel p-4 sm:p-5" aria-labelledby="user-profile-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="user-profile-title" className="truncate text-base font-semibold text-ink">
                  {detail.user.fullName}
                </h2>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{detail.user.email}</p>
                <p className="mt-1 font-mono text-xs text-muted-foreground">{detail.user.id}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {detail.user.suspended ? <StatusBadge tone="danger">Ditangguhkan</StatusBadge> : null}
                {detail.user.emailVerified ? (
                  <StatusBadge tone="success">
                    <ShieldCheck className="size-3" aria-hidden="true" />
                    Terverifikasi
                  </StatusBadge>
                ) : (
                  <StatusBadge tone="warning">Belum verifikasi</StatusBadge>
                )}
                <StatusBadge tone="info">
                  {PLAN_NAMES[detail.user.planCode as PlanCode] ?? detail.user.planCode}
                </StatusBadge>
              </div>
            </div>
            <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-muted-foreground">Bergabung</dt>
                <dd className="mt-0.5 font-medium text-ink">{formatDateID(detail.user.joinedAt)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Onboarding</dt>
                <dd className="mt-0.5 font-medium text-ink">{detail.user.onboardingCompleted ? "Selesai" : "Belum"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Telegram</dt>
                <dd className="mt-0.5 font-medium text-ink">{detail.telegramLinked ? "Tertaut" : "Belum tertaut"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Masa aktif paket</dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {detail.user.periodEnd ? formatDateID(detail.user.periodEnd) : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Telepon</dt>
                <dd className="mt-0.5 font-medium text-ink">{detail.phone || "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Mata uang / locale</dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {detail.currency ?? "—"} / {detail.locale ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Pemakaian AI (total)</dt>
                <dd className="tabular mt-0.5 font-medium text-ink">{detail.usage.aiChat} pesan</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Scan struk (total)</dt>
                <dd className="tabular mt-0.5 font-medium text-ink">{detail.usage.receiptScan} kali</dd>
              </div>
            </dl>
          </section>

          <AdminUserDetailClient detail={detail} canManage={context.canManage} />

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="card-panel overflow-hidden" aria-labelledby="user-orders-title">
              <h2 id="user-orders-title" className="border-b border-line px-4 py-3 text-sm font-semibold text-ink">
                Riwayat pembayaran
              </h2>
              {detail.orders.length === 0 ? (
                <p className="p-4 text-xs text-muted-foreground">Belum ada pesanan pembayaran.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-xs">
                    <thead className="border-b border-line bg-surface-2/60 text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Waktu</th>
                        <th className="px-4 py-2.5 font-medium">Paket</th>
                        <th className="px-4 py-2.5 font-medium">Nominal</th>
                        <th className="px-4 py-2.5 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {detail.orders.map((order) => (
                        <tr key={order.id}>
                          <td className="px-4 py-2.5 text-muted-foreground">{formatDateTimeID(order.createdAt)}</td>
                          <td className="px-4 py-2.5 text-ink">
                            {PLAN_NAMES[order.planCode as PlanCode] ?? order.planCode}
                            <span className="block text-muted-foreground">
                              {order.planCode === "catat"
                                ? "Sekali bayar (selamanya)"
                                : order.billingCycle === "yearly"
                                  ? "Tahunan"
                                  : "Bulanan"}
                              {order.voucherCode ? ` · ${order.voucherCode}` : ""}
                            </span>
                          </td>
                          <td className="tabular px-4 py-2.5 text-ink">{formatRupiah(order.amount)}</td>
                          <td className="px-4 py-2.5">
                            <StatusBadge tone={PAYMENT_TONE[order.status] ?? "neutral"}>
                              {PAYMENT_LABEL[order.status] ?? order.status}
                            </StatusBadge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="card-panel overflow-hidden" aria-labelledby="user-vouchers-title">
              <h2 id="user-vouchers-title" className="border-b border-line px-4 py-3 text-sm font-semibold text-ink">
                Voucher terpakai
              </h2>
              {detail.redemptions.length === 0 ? (
                <p className="p-4 text-xs text-muted-foreground">Belum ada voucher yang dipakai.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] text-left text-xs">
                    <thead className="border-b border-line bg-surface-2/60 text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Kode</th>
                        <th className="px-4 py-2.5 font-medium">Potongan</th>
                        <th className="px-4 py-2.5 font-medium">Status</th>
                        <th className="px-4 py-2.5 font-medium">Waktu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {detail.redemptions.map((item) => (
                        <tr key={item.id}>
                          <td className="px-4 py-2.5 font-medium text-ink">{item.voucherCode}</td>
                          <td className="tabular px-4 py-2.5 text-ink">{formatRupiah(item.discountAmount)}</td>
                          <td className="px-4 py-2.5 text-muted-foreground">{item.status}</td>
                          <td className="px-4 py-2.5 text-muted-foreground">{formatDateTimeID(item.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
