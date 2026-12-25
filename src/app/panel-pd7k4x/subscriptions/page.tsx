import { redirect } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { AdminSubscriptionsTable } from "@/components/admin/admin-subscriptions-table";
import { getAdminContext, isMissingAdminSchemaError } from "@/lib/admin/auth";
import { loadAdminSubscriptions, type AdminSubscriptionRow } from "@/lib/admin/data";

export const dynamic = "force-dynamic";

export default async function AdminSubscriptionsPage() {
  const context = await getAdminContext();
  if (!context) redirect("/dashboard");

  let rows: AdminSubscriptionRow[] = [];
  let errorMessage: string | null = null;
  try {
    rows = await loadAdminSubscriptions(context.admin);
  } catch (error) {
    errorMessage = isMissingAdminSchemaError(error as { code?: string; message?: string } | null)
      ? "Fitur admin belum aktif. Jalankan migrasi Supabase terbaru."
      : "Daftar langganan gagal dimuat. Coba muat ulang halaman.";
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title">Langganan</h1>
        <p className="page-subtitle mt-1">
          Perpanjang, ubah paket, atau cabut langganan pengguna. Setiap perubahan tercatat di audit log.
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
        <AdminSubscriptionsTable rows={rows} canManage={context.canManage} />
      )}
    </div>
  );
}
