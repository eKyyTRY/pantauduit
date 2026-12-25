import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminMfaGate } from "@/components/admin/admin-mfa-gate";
import { AdminShell } from "@/components/admin/admin-shell";
import { getAdminContext } from "@/lib/admin/auth";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Panel Operasional",
  description: "Panel operasional PantauDuit.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

async function findVerifiedTotpFactorId(): Promise<string | null> {
  try {
    const supabase = await getSupabaseServerClient();
    if (!supabase) return null;
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error || !data) return null;
    const factor = (data.totp ?? []).find((item) => item.status === "verified");
    return factor?.id ?? null;
  } catch {
    return null;
  }
}

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const context = await getAdminContext();
  if (!context) redirect("/dashboard");
  if (context.mfaRequired && !context.mfaSatisfied) {
    const factorId = await findVerifiedTotpFactorId();
    if (factorId) {
      return <AdminMfaGate factorId={factorId} adminEmail={context.user.email ?? "Admin"} />;
    }
  }
  return (
    <AdminShell adminEmail={context.user.email ?? "Admin"} role={context.role} canManage={context.canManage}>
      {children}
    </AdminShell>
  );
}
