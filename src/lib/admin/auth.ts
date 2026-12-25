import type { SupabaseClient, User } from "@supabase/supabase-js";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { checkAdminRateLimit } from "@/lib/admin/rate-limit";

export type AdminRole = "super_admin" | "support";

export interface AdminContext {
  user: User;
  admin: SupabaseClient;
  role: AdminRole;
  mfaRequired: boolean;
  mfaSatisfied: boolean;
  mfaVerified: boolean;
  canManage: boolean;
}

export function isMissingAdminSchemaError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "42703" ||
    error.code === "PGRST202" ||
    error.code === "PGRST205" ||
    Boolean(error.message?.toLowerCase().includes("could not find the table")) ||
    Boolean(error.message?.toLowerCase().includes("could not find the function"))
  );
}

async function hasVerifiedMfaFactor(admin: SupabaseClient, userId: string): Promise<boolean> {
  try {
    const api = admin.auth.admin as unknown as {
      mfa?: { listFactors?: (input: { userId: string }) => Promise<{ data?: { factors?: Array<{ status?: string }> } | null; error?: unknown }> };
    };
    if (!api.mfa?.listFactors) return false;
    const { data, error } = await api.mfa.listFactors({ userId });
    if (error || !data?.factors) return false;
    return data.factors.some((factor) => factor.status === "verified");
  } catch {
    return false;
  }
}

async function currentAal(supabase: Awaited<ReturnType<typeof getSupabaseServerClient>>): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data) return null;
    return data.currentLevel ?? null;
  } catch {
    return null;
  }
}

export async function getAdminContext(): Promise<AdminContext | null> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const admin = getSupabaseAdminClient();
  if (!admin) return null;
  const { data: row, error: adminError } = await admin
    .from("admin_users")
    .select("*")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (adminError || !row) return null;
  const record = row as Record<string, unknown>;
  if (record.is_active === false) return null;
  const role: AdminRole = record.role === "support" ? "support" : "super_admin";
  const mfaRequired = record.mfa_required === true;
  const [verified, level] = await Promise.all([
    mfaRequired ? hasVerifiedMfaFactor(admin, data.user.id) : Promise.resolve(false),
    mfaRequired ? currentAal(supabase) : Promise.resolve(null),
  ]);
  const mfaSatisfied = !mfaRequired || (verified && level === "aal2");
  return {
    user: data.user,
    admin,
    role,
    mfaRequired,
    mfaSatisfied,
    mfaVerified: verified,
    canManage: role === "super_admin" && mfaSatisfied,
  };
}

export async function requireAdmin(): Promise<AdminContext> {
  const context = await getAdminContext();
  if (!context) throw new Error("ADMIN_UNAUTHORIZED");
  return context;
}

export async function requireSuperAdmin(): Promise<AdminContext> {
  const context = await requireAdmin();
  if (context.role !== "super_admin") throw new Error("ADMIN_FORBIDDEN");
  if (!context.mfaSatisfied) throw new Error("ADMIN_MFA_REQUIRED");
  const rate = checkAdminRateLimit(`admin-mutation:${context.user.id}`, 60, 60_000);
  if (!rate.allowed) throw new Error("ADMIN_RATE_LIMITED");
  return context;
}

export async function writeAdminAudit(
  admin: SupabaseClient,
  user: User,
  entry: {
    action: string;
    targetType?: string | null;
    targetId?: string | null;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  const { error } = await admin.from("admin_audit_logs").insert({
    admin_user_id: user.id,
    admin_email: user.email ?? null,
    action: entry.action,
    target_type: entry.targetType ?? null,
    target_id: entry.targetId ?? null,
    details: entry.details ?? {},
  });
  if (error) {
    console.error("[admin/audit] gagal menulis audit log:", error.message);
  }
}
