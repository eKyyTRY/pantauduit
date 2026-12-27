import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getPlanEntitlements,
  isPlanCode,
  type PlanCode,
  type PlanEntitlements,
} from "./entitlements";
import { isFeatureEnabled } from "./feature-flags";

export interface UserPlanInfo {
  plan: PlanCode;
  entitlements: PlanEntitlements;
}

export function resolvePlanFromSubscription(
  row: { plan_code?: unknown; status?: unknown; current_period_end?: unknown } | null | undefined,
): PlanCode {
  if (!row) return "free";
  if (!isPlanCode(row.plan_code) || row.plan_code === "free") return "free";
  // Paket Catat berlaku selamanya setelah pembayaran.
  if (row.plan_code === "catat") return "catat";
  if (row.status === "active") {
    if (typeof row.current_period_end === "string") {
      const end = new Date(row.current_period_end);
      if (Number.isFinite(end.getTime()) && end.getTime() <= Date.now()) return "catat";
    }
    return row.plan_code;
  }
  // Pembeli Pantau/Bareng tetap memiliki paket Catat selamanya.
  return "catat";
}

export async function getPlanForUser(
  supabase: SupabaseClient | null,
  userId: string | null | undefined,
): Promise<PlanCode> {
  if (!supabase || !userId) return "free";
  const { data, error } = await supabase
    .from("subscriptions")
    .select("plan_code, status, current_period_end")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return "free";
  return resolvePlanFromSubscription(data);
}

export async function getPlanInfoForUser(
  supabase: SupabaseClient | null,
  userId: string | null | undefined,
): Promise<UserPlanInfo> {
  const plan = await getPlanForUser(supabase, userId);
  const entitlements = { ...getPlanEntitlements(plan) };
  if (entitlements.telegramAccess && !(await isFeatureEnabled("telegram_bot"))) {
    entitlements.telegramAccess = false;
  }
  return { plan, entitlements };
}
