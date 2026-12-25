import { redirect } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { AdminUsersTable } from "@/components/admin/admin-users-table";
import { getAdminContext, isMissingAdminSchemaError } from "@/lib/admin/auth";
import { loadAdminUsers, type AdminUserRow } from "@/lib/admin/data";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const context = await getAdminContext();
  if (!context) redirect("/dashboard");

  let users: AdminUserRow[] = [];
  let errorMessage: string | null = null;
  try {
    users = await loadAdminUsers(context.admin);
  } catch (error) {
    errorMessage = isMissingAdminSchemaError(error as { code?: string; message?: string } | null)
      ? "Fitur admin belum aktif. Jalankan migrasi Supabase terbaru."
      : "Daftar pengguna gagal dimuat. Coba muat ulang halaman.";
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title">Pengguna</h1>
        <p className="page-subtitle mt-1">
          Kelola akun dan lihat status paket. Data keuangan pribadi pengguna tidak ditampilkan di sini.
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
        <AdminUsersTable users={users} canManage={context.canManage} />
      )}
    </div>
  );
}
