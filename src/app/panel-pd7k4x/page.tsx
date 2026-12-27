import Link from "next/link";
import { redirect } from "next/navigation";
import { CircleAlert, CreditCard, Crown, Tag, Users } from "lucide-react";
import { StatusBadge, type StatusTone } from "@/components/controls";
import { getAdminContext, isMissingAdminSchemaError } from "@/lib/admin/auth";
import { loadAdminOverview, type AdminOverviewData } from "@/lib/admin/data";
import { formatDateTimeID, formatRupiah } from "@/lib/format";
import { PLAN_NAMES, type PlanCode } from "@/lib/entitlements";
import { ADMIN_PANEL_PATH } from "@/lib/admin/path";

export const dynamic = "force-dynamic";

const PAYMENT_TONE: Record<string, StatusTone> = {
  paid: "success",
  pending: "warning",
  failed: "danger",
  canceled: "neutral",
  expired: "neutral",
};

const PAYMENT_LABEL: Record<string, string> = {
  paid: "Lunas",
  pending: "Menunggu",
  failed: "Gagal",
  canceled: "Dibatalkan",
  expired: "Kedaluwarsa",
};

function planLabel(code: string): string {
  return PLAN_NAMES[code as PlanCode] ?? code;
}

export default async function AdminOverviewPage() {
  const context = await getAdminContext();
  if (!context) redirect("/dashboard");

  let data: AdminOverviewData | null = null;
  let errorMessage: string | null = null;
  try {
    data = await loadAdminOverview(context.admin);
  } catch (error) {
    errorMessage = isMissingAdminSchemaError(error as { code?: string; message?: string } | null)
      ? "Fitur admin belum aktif. Jalankan migrasi Supabase terbaru."
      : "Data ringkasan gagal dimuat. Coba muat ulang halaman.";
  }

  if (!data) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="page-title">Ringkasan admin</h1>
          <p className="page-subtitle mt-1">Pantau pengguna, langganan, dan pembayaran PantauDuit.</p>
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
    { label: "Total pengguna", value: String(data.totalUsers), icon: Users, tone: "text-primary" },
    { label: "Langganan aktif", value: String(data.activeSubscriptions), icon: Crown, tone: "text-primary" },
    {
      label: "Pendapatan bulan ini",
      value: formatRupiah(data.revenueThisMonth),
      icon: CreditCard,
      tone: "text-primary",
    },
    {
      label: "Order pending",
      value: String(data.pendingOrders),
      icon: CircleAlert,
      tone: data.pendingOrders > 0 ? "text-warning" : "text-muted-foreground",
    },
    { label: "Voucher aktif", value: String(data.activeVouchers), icon: Tag, tone: "text-primary" },
    { label: "Voucher terpakai", value: String(data.redeemedVouchers), icon: Tag, tone: "text-primary" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Ringkasan admin</h1>
        <p className="page-subtitle mt-1">Pantau pengguna, langganan, dan pembayaran PantauDuit.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="card-panel p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">{card.label}</p>
                <Icon className={`size-4 shrink-0 ${card.tone}`} aria-hidden="true" />
              </div>
              <p className="tabular mt-2 text-2xl font-bold tracking-tight text-ink">{card.value}</p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card-panel p-4 sm:p-5" aria-labelledby="admin-plan-distribution">
          <h2 id="admin-plan-distribution" className="text-sm font-semibold text-ink">
            Sebaran paket
          </h2>
          <ul className="mt-4 space-y-3">
            {Object.entries(data.planCounts).map(([code, count]) => {
              const total = Math.max(1, data.totalUsers);
              const percent = Math.round((count / total) * 100);
              return (
                <li key={code}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-ink">{planLabel(code)}</span>
                    <span className="tabular text-muted-foreground">
                      {count} pengguna · {percent}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">
            {data.paidOrdersThisMonth} pembayaran lunas tercatat bulan ini.
          </p>
        </section>

        <section className="card-panel p-4 sm:p-5" aria-labelledby="admin-recent-orders">
          <div className="flex items-center justify-between gap-2">
            <h2 id="admin-recent-orders" className="text-sm font-semibold text-ink">
              Pesanan terbaru
            </h2>
            <Link href={`${ADMIN_PANEL_PATH}/payments`} className="text-xs font-semibold text-primary hover:underline">
              Lihat semua
            </Link>
          </div>
          {data.recentOrders.length === 0 ? (
            <p className="mt-4 text-xs text-muted-foreground">Belum ada pesanan pembayaran.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {data.recentOrders.map((order) => (
                <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink">{order.email}</p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {planLabel(order.planCode)} ·{" "}
                      {order.planCode === "catat"
                        ? "Sekali bayar"
                        : order.billingCycle === "yearly"
                          ? "Tahunan"
                          : "Bulanan"}{" "}
                      · {formatDateTimeID(order.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="tabular text-xs font-semibold text-ink">{formatRupiah(order.amount)}</span>
                    <StatusBadge tone={PAYMENT_TONE[order.status] ?? "neutral"}>
                      {PAYMENT_LABEL[order.status] ?? order.status}
                    </StatusBadge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
