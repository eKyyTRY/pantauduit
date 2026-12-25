import { redirect } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { AdminNotificationsClient } from "@/components/admin/admin-notifications-client";
import { getAdminContext, isMissingAdminSchemaError } from "@/lib/admin/auth";
import {
  loadAdminNotifications,
  loadAdminUserOptions,
  loadNotificationTemplates,
  type AdminNotificationRow,
  type AdminNotificationTemplateRow,
  type AdminUserOption,
} from "@/lib/admin/data";

export const dynamic = "force-dynamic";

export default async function AdminNotificationsPage() {
  const context = await getAdminContext();
  if (!context) redirect("/dashboard");

  let notifications: AdminNotificationRow[] = [];
  let users: AdminUserOption[] = [];
  let templates: AdminNotificationTemplateRow[] = [];
  let errorMessage: string | null = null;
  try {
    [notifications, users] = await Promise.all([
      loadAdminNotifications(context.admin),
      loadAdminUserOptions(context.admin),
    ]);
    try {
      templates = await loadNotificationTemplates(context.admin);
    } catch {
      templates = [];
    }
  } catch (error) {
    errorMessage = isMissingAdminSchemaError(error as { code?: string; message?: string } | null)
      ? "Fitur notifikasi belum aktif. Jalankan migrasi Supabase terbaru."
      : "Data notifikasi gagal dimuat. Coba muat ulang halaman.";
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title">Notifikasi</h1>
        <p className="page-subtitle mt-1">
          Buat pengumuman untuk semua pengguna, pengguna paket tertentu, atau satu pengguna. Notifikasi tampil di
          lonceng aplikasi.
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
        <AdminNotificationsClient
          notifications={notifications}
          users={users}
          templates={templates}
          canManage={context.canManage}
        />
      )}
    </div>
  );
}
