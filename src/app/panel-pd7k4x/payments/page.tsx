import { redirect } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { AdminPaymentsTable } from "@/components/admin/admin-payments-table";
import { getAdminContext, isMissingAdminSchemaError } from "@/lib/admin/auth";
import { loadAdminPaymentOrders, type AdminPaymentOrderRow } from "@/lib/admin/data";

export const dynamic = "force-dynamic";

export default async function AdminPaymentsPage() {
  const context = await getAdminContext();
  if (!context) redirect("/dashboard");

  let rows: AdminPaymentOrderRow[] = [];
  let errorMessage: string | null = null;
  try {
    rows = await loadAdminPaymentOrders(context.admin);
  } catch (error) {
    errorMessage = isMissingAdminSchemaError(error as { code?: string; message?: string } | null)
      ? "Fitur admin belum aktif. Jalankan migrasi Supabase terbaru."
      : "Daftar pembayaran gagal dimuat. Coba muat ulang halaman.";
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title">Pembayaran</h1>
        <p className="page-subtitle mt-1">
          Pantau pesanan Duitku, sinkronkan status, dan selesaikan pembayaran yang tertunda.
        </p>
      </div>
      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{errorMessage}</p>
        </div>
      ) : (
        <AdminPaymentsTable rows={rows} canManage={context.canManage} />
      )}
    </div>
  );
}
