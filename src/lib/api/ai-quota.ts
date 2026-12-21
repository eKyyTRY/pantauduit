import type { SupabaseClient } from "@supabase/supabase-js";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function startOfDayWibIso(now = Date.now()): string {
  const shifted = new Date(now + WIB_OFFSET_MS);
  const startShifted = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());
  return new Date(startShifted - WIB_OFFSET_MS).toISOString();
}

export function endOfDayWibIso(now = Date.now()): string {
  return new Date(Date.parse(startOfDayWibIso(now)) + DAY_MS).toISOString();
}

const localDaily = new Map<string, { day: string; count: number }>();

export interface AiQuotaResult {
  allowed: boolean;
  used: number;
}

/**
 * Kuota pesan AI dihitung di server.
 * Mode remote: menghitung pesan pengguna hari ini (WIB) di tabel ai_messages milik pengguna.
 * Mode lokal / gagal query: penghitung memori per hari.
 */
export async function consumeAiQuota(
  supabase: SupabaseClient | null,
  userKey: string,
  limit: number,
  now = Date.now(),
): Promise<AiQuotaResult> {
  const day = startOfDayWibIso(now);
  if (supabase && userKey.startsWith("user:")) {
    const userId = userKey.slice("user:".length);
    const { count, error } = await supabase
      .from("ai_messages")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("role", "user")
      .gte("created_at", day)
      .lt("created_at", endOfDayWibIso(now));
    if (!error && typeof count === "number") {
      return { allowed: count <= limit, used: count };
    }
  }
  const entry = localDaily.get(userKey);
  const used = entry && entry.day === day ? entry.count : 0;
  if (used >= limit) return { allowed: false, used };
  localDaily.set(userKey, { day, count: used + 1 });
  if (localDaily.size > 5000) {
    for (const [key, value] of localDaily) {
      if (value.day !== day) localDaily.delete(key);
    }
  }
  return { allowed: true, used: used + 1 };
}
