import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, rateLimitResponse } from "@/lib/api/rate-limit";

export const dynamic = "force-dynamic";

async function removeUserFiles(admin: SupabaseClient, bucket: "receipts" | "avatars", userId: string) {
  const { data: entries } = await admin.storage.from(bucket).list(userId, { limit: 1000 });
  if (!entries || entries.length === 0) return;
  const paths: string[] = [];
  for (const entry of entries) {
    if (entry.id) {
      paths.push(`${userId}/${entry.name}`);
      continue;
    }
    const { data: children } = await admin.storage.from(bucket).list(`${userId}/${entry.name}`, { limit: 1000 });
    for (const child of children ?? []) {
      if (child.id) paths.push(`${userId}/${entry.name}/${child.name}`);
    }
  }
  if (paths.length > 0) {
    await admin.storage.from(bucket).remove(paths);
  }
}

export async function POST() {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase belum dikonfigurasi di server." }, { status: 503 });
  }
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return NextResponse.json({ error: "Sesi tidak valid. Silakan masuk kembali." }, { status: 401 });
  }
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Penghapusan akun memerlukan SUPABASE_SERVICE_ROLE_KEY di server." },
      { status: 503 },
    );
  }
  const userId = userData.user.id;
  const limit = checkRateLimit(`account-delete:${userId}`, 3, 60 * 60 * 1000);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfter, "Terlalu banyak percobaan penghapusan akun. Coba lagi nanti.");
  }
  try {
    await removeUserFiles(admin, "receipts", userId);
    await removeUserFiles(admin, "avatars", userId);
  } catch {
    // Penghapusan akun tetap dilanjutkan meski pembersihan file Storage gagal.
  }
  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) {
    return NextResponse.json({ error: "Akun gagal dihapus. Coba lagi beberapa saat." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
