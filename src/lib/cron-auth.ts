import { safeEqualText } from "@/lib/secure-compare";

export type CronAuthResult = { ok: true } | { ok: false; status: number; error: string };

export function authorizeCron(request: Request): CronAuthResult {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return { ok: false, status: 503, error: "CRON_SECRET belum dikonfigurasi." };
  }
  const header = request.headers.get("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7) : request.headers.get("x-cron-secret");
  if (!token || !safeEqualText(token, secret)) {
    return { ok: false, status: 401, error: "Tidak diizinkan." };
  }
  return { ok: true };
}
