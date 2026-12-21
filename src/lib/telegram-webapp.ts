import { createHmac, timingSafeEqual } from "node:crypto";

export interface TelegramWebAppUser {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
}

export type TelegramInitDataResult =
  | { ok: true; user: TelegramWebAppUser; authDate: number }
  | { ok: false; reason: "missing_hash" | "invalid_hash" | "expired" | "invalid_user" };

export function validateTelegramInitData(
  initData: string,
  botToken: string,
  options: { maxAgeSeconds?: number; now?: number } = {},
): TelegramInitDataResult {
  if (!initData || !botToken) return { ok: false, reason: "invalid_hash" };
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return { ok: false, reason: "missing_hash" };
  params.delete("hash");

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
  const computed = createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  const hashBuffer = Buffer.from(hash, "utf8");
  const computedBuffer = Buffer.from(computed, "utf8");
  if (hashBuffer.length !== computedBuffer.length || !timingSafeEqual(hashBuffer, computedBuffer)) {
    return { ok: false, reason: "invalid_hash" };
  }

  const authDate = Number(params.get("auth_date"));
  const now = options.now ?? Math.floor(Date.now() / 1000);
  const maxAge = options.maxAgeSeconds ?? 3600;
  if (!Number.isFinite(authDate) || authDate <= 0) return { ok: false, reason: "expired" };
  if (now - authDate > maxAge || authDate - now > 60) return { ok: false, reason: "expired" };

  const rawUser = params.get("user");
  if (!rawUser) return { ok: false, reason: "invalid_user" };
  try {
    const parsed = JSON.parse(rawUser) as {
      id?: unknown;
      username?: unknown;
      first_name?: unknown;
      last_name?: unknown;
    };
    if (typeof parsed.id !== "number" || !Number.isFinite(parsed.id)) {
      return { ok: false, reason: "invalid_user" };
    }
    return {
      ok: true,
      authDate,
      user: {
        id: parsed.id,
        username: typeof parsed.username === "string" ? parsed.username : undefined,
        first_name: typeof parsed.first_name === "string" ? parsed.first_name : undefined,
        last_name: typeof parsed.last_name === "string" ? parsed.last_name : undefined,
      },
    };
  } catch {
    return { ok: false, reason: "invalid_user" };
  }
}
