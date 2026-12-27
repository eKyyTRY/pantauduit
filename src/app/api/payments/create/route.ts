import { NextResponse } from "next/server";
import { requestOrigin } from "@/lib/supabase/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { buildMerchantOrderId, createDuitkuInvoice, getDuitkuConfig } from "@/lib/duitku";
import { applyPaymentOrderStatus, type PaymentOrderRecord } from "@/lib/payment-orders";
import { findPaidTier } from "@/lib/payments";
import { priceForTier, resolveBillingCycle, storedBillingCycle } from "@/lib/pricing";
import { normalizeVoucherCode } from "@/lib/vouchers";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { checkRateLimit, rateLimitResponse } from "@/lib/api/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    Boolean(error.message?.toLowerCase().includes("could not find the table"))
  );
}

export async function POST(request: Request) {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return jsonError("Pembayaran online memerlukan koneksi Supabase yang sudah dikonfigurasi.", 503);
  }

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return jsonError("Sesi tidak valid. Silakan masuk kembali.", 401);
  }
  const user = userData.user;
  const limit = checkRateLimit(`payments-create:${user.id}`, 8, 60_000);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfter, "Terlalu banyak permintaan pembayaran. Tunggu sebentar lalu coba lagi.");
  }
  if (!user.email) {
    return jsonError("Akun tidak memiliki alamat email untuk pembayaran.", 400);
  }

  const body = (await request.json().catch(() => null)) as
    | { plan?: unknown; billing?: unknown; voucherCode?: unknown }
    | null;
  const planCode = typeof body?.plan === "string" ? body.plan : null;
  const billingValue = typeof body?.billing === "string" ? body.billing : null;
  const voucherCode = typeof body?.voucherCode === "string" ? normalizeVoucherCode(body.voucherCode) : "";
  const tier = findPaidTier(planCode);
  const billing = resolveBillingCycle(tier, billingValue);
  if (!tier || !billing) {
    return jsonError("Paket atau siklus pembayaran tidak valid.", 400);
  }
  const storedCycle = storedBillingCycle(billing);
  const originalAmount = priceForTier(tier, billing);
  if (!Number.isInteger(originalAmount) || originalAmount <= 0) {
    return jsonError("Nominal paket tidak valid.", 400);
  }

  if (voucherCode && !(await isFeatureEnabled("voucher_checkout"))) {
    return jsonError("Voucher sedang dinonaktifkan sementara.", 403);
  }
  const config = getDuitkuConfig();
  if (!config) {
    return jsonError("Pembayaran Duitku belum dikonfigurasi. Isi DUITKU_API_KEY di server.", 503);
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return jsonError("Pembayaran memerlukan SUPABASE_SERVICE_ROLE_KEY di server.", 503);
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL?.trim() || requestOrigin(request)).replace(/\/+$/, "");
  const merchantOrderId = buildMerchantOrderId();
  const productDetails = `PantauDuit ${tier.name} - ${
    billing === "lifetime"
      ? "Sekali bayar (selamanya)"
      : billing === "yearly"
        ? "Tahunan (12 bulan)"
        : "Bulanan (1 bulan)"
  }`;

  const { data: inserted, error: insertError } = await admin
    .from("payment_orders")
    .insert({
      user_id: user.id,
      merchant_order_id: merchantOrderId,
      plan_code: tier.code,
      billing_cycle: storedCycle,
      amount: originalAmount,
      original_amount: originalAmount,
      discount_amount: 0,
      status: "pending",
    })
    .select("id")
    .single();

  if (insertError || !inserted) {
    if (isMissingTableError(insertError)) {
      return jsonError("Tabel pembayaran belum tersedia. Jalankan migrasi Supabase terlebih dahulu.", 503);
    }
    return jsonError("Pesanan pembayaran gagal dibuat. Coba lagi.", 500);
  }

  let amount = originalAmount;

  if (voucherCode) {
    const { data: claimData, error: claimError } = await admin.rpc("claim_voucher", {
      p_code: voucherCode,
      p_user_id: user.id,
      p_plan_code: tier.code,
      p_billing_cycle: billing,
      p_original_amount: originalAmount,
      p_order_id: inserted.id,
    });

    if (claimError) {
      await admin.from("payment_orders").delete().eq("id", inserted.id);
      if (isMissingTableError(claimError)) {
        return jsonError("Fitur voucher belum tersedia. Jalankan migrasi Supabase terbaru.", 503);
      }
      return jsonError("Voucher gagal diterapkan. Coba lagi.", 500);
    }

    const claim = claimData as { ok?: unknown; error?: unknown; amount?: unknown } | null;
    if (!claim?.ok) {
      await admin.from("payment_orders").delete().eq("id", inserted.id);
      const message = typeof claim?.error === "string" ? claim.error : "Voucher gagal diterapkan.";
      return jsonError(message, 400);
    }

    const claimedAmount = Number(claim.amount);
    if (!Number.isInteger(claimedAmount) || claimedAmount < 0 || claimedAmount > originalAmount) {
      await admin.from("payment_orders").delete().eq("id", inserted.id);
      return jsonError("Nominal voucher tidak valid.", 500);
    }
    amount = claimedAmount;

    if (amount === 0) {
      const record: PaymentOrderRecord = {
        id: inserted.id,
        user_id: user.id,
        merchant_order_id: merchantOrderId,
        plan_code: tier.code,
        billing_cycle: storedCycle,
        amount: 0,
        status: "pending",
      };
      const applied = await applyPaymentOrderStatus(admin, record, {
        status: "paid",
        resultCode: "VOUCHER",
        reference: null,
        paymentCode: null,
      });
      if (!applied.ok) {
        return jsonError(applied.error, 500);
      }
      return NextResponse.json({ ok: true, orderId: merchantOrderId, paid: true });
    }
  }

  const fullName =
    (typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name.trim()) ||
    user.email.split("@")[0];

  const invoice = await createDuitkuInvoice(
    {
      paymentAmount: amount,
      merchantOrderId,
      productDetails,
      email: user.email,
      customerVaName: fullName,
      callbackUrl: `${appUrl}/api/payments/webhook`,
      returnUrl: `${appUrl}/checkout/status?order=${encodeURIComponent(merchantOrderId)}`,
    },
    config,
  );

  if (!invoice.ok) {
    await admin
      .from("payment_orders")
      .update({ status: "failed", result_code: "INQUIRY_FAILED" })
      .eq("id", inserted.id);
    await admin.rpc("release_voucher_redemption", { p_order_id: inserted.id });
    return jsonError(invoice.error, 502);
  }

  const { error: updateError } = await admin
    .from("payment_orders")
    .update({ duitku_reference: invoice.reference })
    .eq("id", inserted.id);

  if (updateError) {
    return jsonError("Pesanan dibuat tetapi referensi pembayaran gagal disimpan. Coba lagi.", 500);
  }

  return NextResponse.json({
    ok: true,
    orderId: merchantOrderId,
    paymentUrl: invoice.paymentUrl,
  });
}
