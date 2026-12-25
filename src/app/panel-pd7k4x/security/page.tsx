import { redirect } from "next/navigation";
import { CircleAlert, Lock, ShieldCheck } from "lucide-react";
import { AdminSecurityClient } from "@/components/admin/admin-security-client";
import { getAdminContext, isMissingAdminSchemaError } from "@/lib/admin/auth";
import { loadAdminTeam, type AdminTeamRow } from "@/lib/admin/data";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function ownVerifiedFactorId(): Promise<string | null> {
  try {
    const supabase = await getSupabaseServerClient();
    if (!supabase) return null;
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error || !data) return null;
    return (data.totp ?? []).find((factor) => factor.status === "verified")?.id ?? null;
  } catch {
    return null;
  }
}

export default async function AdminSecurityPage() {
  const context = await getAdminContext();
  if (!context) redirect("/dashboard");

  let team: AdminTeamRow[] = [];
  let errorMessage: string | null = null;
  try {
    team = await loadAdminTeam(context.admin);
  } catch (error) {
    errorMessage = isMissingAdminSchemaError(error as { code?: string; message?: string } | null)
      ? "Fitur keamanan admin belum aktif. Jalankan migrasi Supabase terbaru."
      : "Data tim admin gagal dimuat. Coba muat ulang halaman.";
  }
  const factorId = await ownVerifiedFactorId();

  const checklist = [
    "Semua aksi perubahan wajib super admin dan melewati rate limit 60 aksi/menit per admin.",
    "Tabel admin, voucher, catatan, feature flag, dan audit hanya bisa diakses service role; RLS menolak klien.",
    "Audit log bersifat append-only dengan trigger yang menolak UPDATE dan DELETE.",
    "Nilai sensitif (service role, API key) tidak pernah dikirim ke browser atau ditulis ke audit.",
    "Pratinjau pengguna bersifat baca saja dan tidak menampilkan data keuangan pribadi.",
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title">Keamanan</h1>
        <p className="page-subtitle mt-1">
          Kelola peran admin, 2FA, dan periksa postur keamanan panel. Semua perubahan tercatat di audit log.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card-panel p-4">
          <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
            Peran kamu
          </p>
          <p className="mt-2 text-base font-semibold text-ink">
            {context.role === "super_admin" ? "Super admin" : "Support (baca saja)"}
          </p>
        </div>
        <div className="card-panel p-4">
          <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Lock className="size-4 text-primary" aria-hidden="true" />
            Status 2FA
          </p>
          <p className="mt-2 text-base font-semibold text-ink">
            {context.mfaVerified ? (context.mfaRequired ? "Aktif & wajib" : "Aktif") : "Belum aktif"}
          </p>
        </div>
        <div className="card-panel p-4">
          <p className="text-xs font-medium text-muted-foreground">Izin perubahan data</p>
          <p className="mt-2 text-base font-semibold text-ink">{context.canManage ? "Diizinkan" : "Tidak diizinkan"}</p>
        </div>
      </div>

      <section className="card-panel p-4 sm:p-5" aria-labelledby="security-checklist-title">
        <h2 id="security-checklist-title" className="text-sm font-semibold text-ink">
          Kontrol keamanan aktif
        </h2>
        <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
          {checklist.map((item) => (
            <li key={item} className="flex gap-2">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{errorMessage}</p>
        </div>
      ) : (
        <AdminSecurityClient
          team={team}
          canManage={context.canManage}
          mfaVerified={context.mfaVerified}
          factorId={factorId}
          mfaRequired={context.mfaRequired}
          currentUserId={context.user.id}
        />
      )}
    </div>
  );
}
