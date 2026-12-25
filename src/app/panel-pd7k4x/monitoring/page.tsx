import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, CircleAlert, CreditCard, Send, Sparkles } from "lucide-react";
import { AdminFeatureFlagsClient } from "@/components/admin/admin-feature-flags-client";
import { StatusBadge } from "@/components/controls";
import { getAdminContext, isMissingAdminSchemaError } from "@/lib/admin/auth";
import { loadMonitoringData, type AdminMonitoringData } from "@/lib/admin/data";
import { ADMIN_PANEL_PATH } from "@/lib/admin/path";
import { formatDateTimeID } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminMonitoringPage() {
  const context = await getAdminContext();
  if (!context) redirect("/dashboard");

  let data: AdminMonitoringData | null = null;
  let errorMessage: string | null = null;
  try {
    data = await loadMonitoringData(context.admin);
  } catch (error) {
    errorMessage = isMissingAdminSchemaError(error as { code?: string; message?: string } | null)
      ? "Fitur monitoring belum aktif. Jalankan migrasi Supabase terbaru."
      : "Data monitoring gagal dimuat. Coba muat ulang halaman.";
  }

  if (!data) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="page-title">Monitoring</h1>
          <p className="page-subtitle mt-1">Status integrasi, antrean pembayaran, kuota AI, dan kontrol fitur.</p>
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

  const cards = [
    { label: "Order pending", value: String(data.pendingOrders) },
    { label: "Lunas 24 jam", value: String(data.paidOrders24h) },
    { label: "Gagal 24 jam", value: String(data.failedOrders24h) },
    { label: "Order refund", value: String(data.refundedOrders) },
    { label: "Langganan berakhir ≤7 hari", value: String(data.expiringSubscriptions) },
    { label: "Akun tertaut Telegram", value: String(data.telegramLinks) },
    { label: "Chat AI bulan ini", value: String(data.aiChatThisMonth) },
    { label: "Scan struk bulan ini", value: String(data.receiptScanThisMonth) },
    { label: "Notifikasi aktif", value: String(data.activeNotifications) },
    { label: "Voucher aktif", value: String(data.activeVouchers) },
    { label: "Total pengguna", value: String(data.totalUsers) },
    { label: "Langganan aktif", value: String(data.activeSubscriptions) },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Monitoring</h1>
        <p className="page-subtitle mt-1">
          Status integrasi, antrean pembayaran, kuota AI, dan kontrol fitur operasional.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="card-panel p-4">
            <p className="text-xs font-medium text-muted-foreground">{card.label}</p>
            <p className="tabular mt-2 text-2xl font-bold tracking-tight text-ink">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card-panel p-4 sm:p-5" aria-labelledby="integration-status-title">
          <h2 id="integration-status-title" className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Activity className="size-4 text-primary" aria-hidden="true" />
            Status integrasi
          </h2>
          <ul className="mt-3 divide-y divide-line text-xs">
            <li className="flex items-center justify-between gap-3 py-3">
              <span className="flex items-center gap-2 text-muted-foreground">
                <CreditCard className="size-3.5" aria-hidden="true" />
                Duitku (webhook & pembayaran)
              </span>
              <StatusBadge tone={data.duitkuConfigured ? "success" : "warning"}>
                {data.duitkuConfigured ? "Terkonfigurasi" : "Belum"}
              </StatusBadge>
            </li>
            <li className="flex items-center justify-between gap-3 py-3">
              <span className="flex items-center gap-2 text-muted-foreground">
                <Send className="size-3.5" aria-hidden="true" />
                Bot Telegram
              </span>
              <StatusBadge tone={data.telegramConfigured ? "success" : "warning"}>
                {data.telegramConfigured ? "Terkonfigurasi" : "Belum"}
              </StatusBadge>
            </li>
            <li className="flex items-center justify-between gap-3 py-3">
              <span className="flex items-center gap-2 text-muted-foreground">
                <Sparkles className="size-3.5" aria-hidden="true" />
                AI Assistant
              </span>
              <StatusBadge tone={data.flags.find((flag) => flag.key === "ai_assistant")?.isEnabled ? "success" : "neutral"}>
                {data.flags.find((flag) => flag.key === "ai_assistant")?.isEnabled ? "Aktif" : "Nonaktif"}
              </StatusBadge>
            </li>
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            Nilai kredensial tidak ditampilkan di panel. Status hanya memeriksa ketersediaan konfigurasi di server.
          </p>
        </section>

        <section className="card-panel p-4 sm:p-5" aria-labelledby="top-ai-users-title">
          <h2 id="top-ai-users-title" className="text-sm font-semibold text-ink">
            Pengguna AI terbanyak bulan ini
          </h2>
          {data.topAiUsers.length === 0 ? (
            <p className="mt-3 text-xs text-muted-foreground">Belum ada pemakaian AI bulan ini.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line text-xs">
              {data.topAiUsers.map((item) => (
                <li key={item.email} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0 truncate text-ink" title={item.email}>
                    {item.email}
                  </span>
                  <span className="tabular shrink-0 text-muted-foreground">{item.count} pesan</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card-panel p-4 sm:p-5" aria-labelledby="feature-flags-title">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 id="feature-flags-title" className="text-sm font-semibold text-ink">
              Feature flag
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Aktifkan atau nonaktifkan fitur tanpa deploy. Perubahan berlaku langsung di server.
            </p>
          </div>
          {!context.canManage ? <StatusBadge tone="warning">Baca saja</StatusBadge> : null}
        </div>
        <div className="mt-2">
          <AdminFeatureFlagsClient flags={data.flags} canManage={context.canManage} />
        </div>
      </section>

      <section className="card-panel p-4 sm:p-5" aria-labelledby="monitoring-audit-title">
        <div className="flex items-center justify-between gap-2">
          <h2 id="monitoring-audit-title" className="text-sm font-semibold text-ink">
            Aksi admin terbaru
          </h2>
          <Link href={`${ADMIN_PANEL_PATH}/audit`} className="text-xs font-semibold text-primary hover:underline">
            Lihat semua
          </Link>
        </div>
        {data.recentAudit.length === 0 ? (
          <p className="mt-3 text-xs text-muted-foreground">Belum ada aksi admin yang tercatat.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line text-xs">
            {data.recentAudit.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="min-w-0 truncate text-ink">
                  <span className="font-medium">{row.action}</span>
                  <span className="text-muted-foreground"> · {row.adminEmail ?? "-"}</span>
                </span>
                <span className="shrink-0 text-muted-foreground">{formatDateTimeID(row.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
