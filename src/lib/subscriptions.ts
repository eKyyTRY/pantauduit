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
  const row = data as { plan_code?: unknown; status?: unknown; current_period_end?: unknown };
  if (!isPlanCode(row.plan_code) || row.plan_code === "free") return "free";
  if (row.status !== "active") return "free";
  if (typeof row.current_period_end === "string") {
    const end = new Date(row.current_period_end);
    if (Number.isFinite(end.getTime()) && end.getTime() <= Date.now()) return "free";
  }
  return row.plan_code;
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
