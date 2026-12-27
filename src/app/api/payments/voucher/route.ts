import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { findPaidTier } from "@/lib/payments";
import { priceForTier, resolveBillingCycle } from "@/lib/pricing";
import { isFeatureEnabled } from "@/lib/feature-flags";
import {
  calculateVoucherDiscount,
  normalizeVoucherCode,
  voucherDiscountLabel,
  voucherEligibilityError,
  voucherFinalAmount,
  type VoucherDiscountType,
  type VoucherEligibilityRecord,
} from "@/lib/vouchers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ATTEMPT_WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 12;
const attempts = new Map<string, number[]>();

function allowAttempt(userId: string): boolean {
  const now = Date.now();
  const recent = (attempts.get(userId) ?? []).filter((time) => now - time < ATTEMPT_WINDOW_MS);
  if (recent.length >= MAX_ATTEMPTS) {
    attempts.set(userId, recent);
    return false;
  }
  recent.push(now);
  attempts.set(userId, recent);
  if (attempts.size > 500) {
    for (const [key, times] of attempts) {
      if (times.every((time) => now - time >= ATTEMPT_WINDOW_MS)) attempts.delete(key);
    }
  }
  return true;
}

function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

export async function POST(request: Request) {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return jsonError("Voucher memerlukan koneksi Supabase.", 503);
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return jsonError("Sesi tidak valid. Silakan masuk kembali.", 401);
  }
  if (!allowAttempt(userData.user.id)) {
    return jsonError("Terlalu banyak percobaan kode voucher. Tunggu sebentar lalu coba lagi.", 429);
  }
  if (!(await isFeatureEnabled("voucher_checkout"))) {
    return jsonError("Voucher sedang dinonaktifkan sementara.", 403);
  }

  const body = (await request.json().catch(() => null)) as
    | { code?: unknown; plan?: unknown; billing?: unknown }
    | null;
  const rawCode = typeof body?.code === "string" ? body.code : "";
  const code = normalizeVoucherCode(rawCode);
  if (!code) return jsonError("Kode voucher wajib diisi.", 400);

  const planCode = typeof body?.plan === "string" ? body.plan : null;
  const billingValue = typeof body?.billing === "string" ? body.billing : null;
  const tier = findPaidTier(planCode);
  const billing = resolveBillingCycle(tier, billingValue);
  if (!tier || !billing) {
    return jsonError("Paket atau siklus pembayaran tidak valid.", 400);
  }
  const originalAmount = priceForTier(tier, billing);

  const admin = getSupabaseAdminClient();
  if (!admin) return jsonError("Voucher memerlukan konfigurasi server.", 503);

  const { data: voucher, error: voucherError } = await admin
    .from("vouchers")
    .select(
      "id, code, description, discount_type, discount_value, applies_to_plan, applies_to_cycle, max_uses, max_uses_per_user, valid_from, valid_until, is_active, assigned_user_id",
    )
    .eq("code", code)
    .maybeSingle();

  if (voucherError) {
    if (voucherError.code === "42P01" || voucherError.code === "PGRST205") {
      return jsonError("Fitur voucher belum tersedia. Jalankan migrasi Supabase terbaru.", 503);
    }
    console.error("[payments/voucher] gagal membaca voucher:", voucherError.message);
    return jsonError("Voucher gagal diperiksa. Coba lagi.", 500);
  }
  if (!voucher) return jsonError("Kode voucher tidak ditemukan atau tidak aktif.", 404);

  const record = voucher as VoucherEligibilityRecord & {
    id: string;
    code: string;
    description: string | null;
    discount_type: VoucherDiscountType;
    discount_value: number;
    max_uses: number | null;
    max_uses_per_user: number;
    assigned_user_id?: string | null;
  };

  if (record.assigned_user_id && record.assigned_user_id !== userData.user.id) {
    return jsonError("Voucher ini tidak berlaku untuk akunmu.", 400);
  }

  const eligibilityError = voucherEligibilityError(record, { planCode: tier.code, billingCycle: billing });
  if (eligibilityError) return jsonError(eligibilityError, 400);

  if (record.max_uses !== null) {
    const { count, error: countError } = await admin
      .from("voucher_redemptions")
      .select("id", { count: "exact", head: true })
      .eq("voucher_id", record.id)
      .in("status", ["reserved", "redeemed"]);
    if (countError) {
      console.error("[payments/voucher] gagal menghitung kuota:", countError.message);
      return jsonError("Voucher gagal diperiksa. Coba lagi.", 500);
    }
    if ((count ?? 0) >= record.max_uses) {
      return jsonError("Kuota voucher sudah habis.", 400);
    }
  }

  const { count: userCount, error: userCountError } = await admin
    .from("voucher_redemptions")
    .select("id", { count: "exact", head: true })
    .eq("voucher_id", record.id)
    .eq("user_id", userData.user.id)
    .in("status", ["reserved", "redeemed"]);
  if (userCountError) {
    console.error("[payments/voucher] gagal menghitung pemakaian pengguna:", userCountError.message);
    return jsonError("Voucher gagal diperiksa. Coba lagi.", 500);
  }
  if ((userCount ?? 0) >= record.max_uses_per_user) {
    return jsonError("Kamu sudah pernah memakai voucher ini.", 400);
  }

  const discountAmount = calculateVoucherDiscount({
    discountType: record.discount_type,
    discountValue: record.discount_value,
    originalAmount,
  });
  if (discountAmount <= 0) {
    return jsonError("Voucher tidak memberikan potongan untuk pesanan ini.", 400);
  }

  return NextResponse.json({
    ok: true,
    code: record.code,
    description: record.description,
    discountType: record.discount_type,
    discountLabel: voucherDiscountLabel(record.discount_type, record.discount_value),
    discountAmount,
    originalAmount,
    finalAmount: voucherFinalAmount(originalAmount, discountAmount),
  });
}
