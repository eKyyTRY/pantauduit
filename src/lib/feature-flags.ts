import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export type FeatureFlagKey = "telegram_bot" | "ai_assistant" | "voucher_checkout";

export interface FeatureFlagRow {
  key: string;
  name: string;
  description: string | null;
  isEnabled: boolean;
  updatedAt: string;
}

const DEFAULT_FLAGS: Record<FeatureFlagKey, { name: string; description: string; isEnabled: boolean }> = {
  telegram_bot: {
    name: "Bot Telegram",
    description: "Mengizinkan akses bot Telegram untuk paket berbayar.",
    isEnabled: true,
  },
  ai_assistant: {
    name: "AI Assistant",
    description: "Mengizinkan chat AI, scan struk, dan insight anomali.",
    isEnabled: true,
  },
  voucher_checkout: {
    name: "Voucher checkout",
    description: "Mengizinkan penerapan kode voucher saat checkout.",
    isEnabled: true,
  },
};

export function isFeatureFlagKey(value: string): value is FeatureFlagKey {
  return value === "telegram_bot" || value === "ai_assistant" || value === "voucher_checkout";
}

export function defaultFeatureFlags(): FeatureFlagRow[] {
  return (Object.keys(DEFAULT_FLAGS) as FeatureFlagKey[]).map((key) => ({
    key,
    name: DEFAULT_FLAGS[key].name,
    description: DEFAULT_FLAGS[key].description,
    isEnabled: DEFAULT_FLAGS[key].isEnabled,
    updatedAt: new Date(0).toISOString(),
  }));
}

export async function loadFeatureFlags(): Promise<FeatureFlagRow[]> {
  const admin = getSupabaseAdminClient();
  if (!admin) return defaultFeatureFlags();
  try {
    const { data, error } = await admin
      .from("feature_flags")
      .select("key, name, description, is_enabled, updated_at")
      .order("key");
    if (error || !data || data.length === 0) return defaultFeatureFlags();
    const rows = data as Array<{
      key: string;
      name: string;
      description: string | null;
      is_enabled: boolean;
      updated_at: string;
    }>;
    const known = new Map(rows.map((row) => [row.key, row]));
    const merged = defaultFeatureFlags().map((fallback) => {
      const row = known.get(fallback.key);
      if (!row) return fallback;
      return {
        key: row.key,
        name: row.name,
        description: row.description,
        isEnabled: Boolean(row.is_enabled),
        updatedAt: row.updated_at,
      };
    });
    const extras = rows
      .filter((row) => !isFeatureFlagKey(row.key))
      .map((row) => ({
        key: row.key,
        name: row.name,
        description: row.description,
        isEnabled: Boolean(row.is_enabled),
        updatedAt: row.updated_at,
      }));
    return [...merged, ...extras];
  } catch {
    return defaultFeatureFlags();
  }
}

export async function isFeatureEnabled(key: FeatureFlagKey): Promise<boolean> {
  const admin = getSupabaseAdminClient();
  if (!admin) return DEFAULT_FLAGS[key].isEnabled;
  try {
    const { data, error } = await admin
      .from("feature_flags")
      .select("is_enabled")
      .eq("key", key)
      .maybeSingle();
    if (error || !data) return DEFAULT_FLAGS[key].isEnabled;
    return Boolean((data as { is_enabled?: unknown }).is_enabled);
  } catch {
    return DEFAULT_FLAGS[key].isEnabled;
  }
}
