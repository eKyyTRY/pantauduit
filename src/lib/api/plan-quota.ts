import type { SupabaseClient } from "@supabase/supabase-js";
import { isUnlimited, monthlyQuotaMessage, type PlanEntitlements } from "@/lib/entitlements";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export type UsageKind = "ai_chat" | "receipt_scan";

export function startOfMonthWibIso(now = Date.now()): string {
  const shifted = new Date(now + WIB_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  return new Date(Date.UTC(year, month, 1) - WIB_OFFSET_MS).toISOString();
}

export function startOfNextMonthWibIso(now = Date.now()): string {
  const shifted = new Date(now + WIB_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  return new Date(Date.UTC(year, month + 1, 1) - WIB_OFFSET_MS).toISOString();
}

const localMonthly = new Map<string, { month: string; count: number }>();
const quotaLocks = new Map<string, Promise<void>>();

async function withQuotaLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = quotaLocks.get(key) ?? Promise.resolve();
  let release: () => void = () => undefined;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => current);
  quotaLocks.set(key, chained);
  await previous;
  try {
    return await task();
  } finally {
    release();
    if (quotaLocks.get(key) === chained) quotaLocks.delete(key);
  }
}

export interface MonthlyQuotaResult {
  allowed: boolean;
  used: number;
  limit: number;
  error?: string;
}

/**
 * Kuota bulanan (WIB) per pengguna untuk AI chat dan scan struk.
 * Unlimited tidak mencatat usage event. Mode lokal/gagal query memakai penghitung memori.
 */
export async function consumeMonthlyQuota(
  supabase: SupabaseClient | null,
  userId: string | null,
  kind: UsageKind,
  limit: number,
  label: string,
  entitlements: PlanEntitlements,
  now = Date.now(),
): Promise<MonthlyQuotaResult> {
  if (limit <= 0) {
    return { allowed: false, used: 0, limit, error: monthlyQuotaMessage(entitlements, label, limit) };
  }
  if (isUnlimited(limit)) {
    return { allowed: true, used: 0, limit };
  }

  const month = startOfMonthWibIso(now);
  const nextMonth = startOfNextMonthWibIso(now);

  if (supabase && userId) {
    return withQuotaLock(`${userId}:${kind}`, async () => {
      const { count, error } = await supabase
        .from("usage_events")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("kind", kind)
        .gte("created_at", month)
        .lt("created_at", nextMonth);
      if (!error && typeof count === "number") {
        if (count >= limit) {
          return { allowed: false, used: count, limit, error: monthlyQuotaMessage(entitlements, label, limit) };
        }
        const { error: insertError } = await supabase
          .from("usage_events")
          .insert({ user_id: userId, kind });
        if (insertError) {
          return { allowed: false, used: count, limit, error: "Kuota pemakaian gagal dicatat. Coba lagi." };
        }
        return { allowed: true, used: count + 1, limit };
      }
      return null;
    }).then((locked) => {
      if (locked) return locked;
      return consumeLocalQuota(userId, kind, limit, label, entitlements, month);
    });
  }

  return consumeLocalQuota(userId, kind, limit, label, entitlements, month);
}

function consumeLocalQuota(
  userId: string | null,
  kind: UsageKind,
  limit: number,
  label: string,
  entitlements: PlanEntitlements,
  month: string,
): MonthlyQuotaResult {
  const key = `${userId ?? "anon"}:${kind}`;
  const entry = localMonthly.get(key);
  const used = entry && entry.month === month ? entry.count : 0;
  if (used >= limit) {
    return { allowed: false, used, limit, error: monthlyQuotaMessage(entitlements, label, limit) };
  }
  localMonthly.set(key, { month, count: used + 1 });
  if (localMonthly.size > 5000) {
    for (const [entryKey, value] of localMonthly) {
      if (value.month !== month) localMonthly.delete(entryKey);
    }
  }
  return { allowed: true, used: used + 1, limit };
}
