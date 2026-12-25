import { redirect } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { AdminVouchersClient } from "@/components/admin/admin-vouchers-client";
import { getAdminContext, isMissingAdminSchemaError } from "@/lib/admin/auth";
import {
  loadAdminRedemptions,
  loadAdminUserOptions,
  loadAdminVouchers,
  type AdminRedemptionRow,
  type AdminUserOption,
  type AdminVoucherRow,
} from "@/lib/admin/data";

export const dynamic = "force-dynamic";

export default async function AdminVouchersPage() {
  const context = await getAdminContext();
  if (!context) redirect("/dashboard");

  let vouchers: AdminVoucherRow[] = [];
  let redemptions: AdminRedemptionRow[] = [];
  let users: AdminUserOption[] = [];
  let errorMessage: string | null = null;
  try {
    [vouchers, redemptions, users] = await Promise.all([
      loadAdminVouchers(context.admin),
      loadAdminRedemptions(context.admin),
      loadAdminUserOptions(context.admin),
    ]);
  } catch (error) {
    errorMessage = isMissingAdminSchemaError(error as { code?: string; message?: string } | null)
      ? "Fitur admin belum aktif. Jalankan migrasi Supabase terbaru."
      : "Data voucher gagal dimuat. Coba muat ulang halaman.";
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title">Voucher</h1>
        <p className="page-subtitle mt-1">
          Buat kode potongan yang langsung terpakai di checkout langganan. Voucher 100% mengaktifkan paket tanpa
          pembayaran.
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
        <AdminVouchersClient vouchers={vouchers} redemptions={redemptions} users={users} canManage={context.canManage} />
      )}
    </div>
  );
}
