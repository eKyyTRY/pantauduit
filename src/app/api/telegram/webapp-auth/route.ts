import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { validateTelegramInitData } from "@/lib/telegram-webapp";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { requestIp } from "@/lib/api/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Body {
  initData?: unknown;
}

function fail(code: string, error: string, status: number) {
  return NextResponse.json({ ok: false, code, error }, { status });
}

const authLocks = new Map<string, Promise<void>>();

async function withEmailLock<T>(email: string, task: () => Promise<T>): Promise<T> {
  const previous = authLocks.get(email) ?? Promise.resolve();
  let release: () => void = () => undefined;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => current);
  authLocks.set(email, chained);
  await previous;
  try {
    return await task();
  } finally {
    release();
    if (authLocks.get(email) === chained) authLocks.delete(email);
  }
}

export async function POST(request: Request) {
  const limit = checkRateLimit(`telegram-webapp-auth:${requestIp(request)}`, 30, 60_000);
  if (!limit.allowed) {
    return fail("rate_limited", "Terlalu banyak percobaan masuk. Coba lagi sebentar.", 429);
  }
  const botToken = (process.env.TELEGRAM_BOT_TOKEN ?? "").trim();
  if (!botToken) return fail("config", "Telegram belum dikonfigurasi di server.", 503);

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return fail("invalid", "Format permintaan tidak valid.", 400);
  }
  const initData = typeof body.initData === "string" ? body.initData : "";
  const validated = validateTelegramInitData(initData, botToken);
  if (!validated.ok) {
    return fail("invalid", "Sesi Telegram tidak valid atau kedaluwarsa. Tutup lalu buka lagi aplikasi dari bot.", 401);
  }

  const admin = getSupabaseAdminClient();
  if (!admin) return fail("config", "Supabase service role belum dikonfigurasi.", 503);

  const { data: link, error: linkError } = await admin
    .from("telegram_links")
    .select("user_id")
    .eq("chat_id", validated.user.id)
    .maybeSingle();
  if (linkError) return fail("server", "Akun Telegram gagal diperiksa.", 500);
  if (!link) {
    return fail(
      "unlinked",
      "Akun Telegram ini belum tertaut ke PantauDuit. Tautkan lewat Pengaturan > Pengingat di aplikasi, atau masuk dengan email.",
      404,
    );
  }

  const userId = String(link.user_id);
  const { data: userData, error: userError } = await admin.auth.admin.getUserById(userId);
  if (userError) return fail("server", "Akun PantauDuit gagal dibaca.", 500);
  const email = userData.user?.email ?? "";
  if (!email) {
    return fail("no_email", "Akun PantauDuit tidak memiliki email. Masuk dengan cara lain.", 400);
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) return fail("config", "Supabase belum dikonfigurasi.", 503);
  const verified = await withEmailLock(email, async () => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const { data: attemptLink, error: attemptGenerateError } = await admin.auth.admin.generateLink({
        type: "magiclink",
        email,
      });
      const attemptToken = attemptLink?.properties?.hashed_token ?? "";
      if (attemptGenerateError || !attemptToken) continue;
      const { error: verifyError } = await supabase.auth.verifyOtp({
        token_hash: attemptToken,
        type: "magiclink",
      });
      if (!verifyError) return true;
    }
    return false;
  });
  if (!verified) {
    return fail("auth_failed", "Sesi masuk gagal dibuat. Coba lagi atau masuk dengan email.", 401);
  }

  return NextResponse.json({ ok: true, next: "/dashboard" });
}
