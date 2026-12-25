import { NextResponse } from "next/server";
import { checkDuitkuTransactionStatus, getDuitkuConfig } from "@/lib/duitku";
import { applyPaymentOrderStatus, type PaymentOrderRecord } from "@/lib/payment-orders";
import { paymentOrderStatusFromTransactionStatusCode } from "@/lib/payments";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { checkRateLimit, rateLimitResponse } from "@/lib/api/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

export async function POST(request: Request) {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return jsonError("Status pembayaran memerlukan koneksi Supabase.", 503);
  }
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return jsonError("Sesi tidak valid. Silakan masuk kembali.", 401);
  }
  const limit = checkRateLimit(`payments-status:${userData.user.id}`, 30, 60_000);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfter, "Terlalu banyak pengecekan status. Tunggu sebentar lalu coba lagi.");
  }

  const body = (await request.json().catch(() => null)) as { orderId?: unknown } | null;
  const orderId = typeof body?.orderId === "string" ? body.orderId.trim() : "";
  if (!orderId) return jsonError("Nomor pesanan wajib diisi.", 400);

  const admin = getSupabaseAdminClient();
  if (!admin) return jsonError("Status pembayaran memerlukan konfigurasi server.", 503);

  const { data: order, error: orderError } = await admin
    .from("payment_orders")
    .select("id, user_id, merchant_order_id, plan_code, billing_cycle, amount, status")
    .eq("merchant_order_id", orderId)
    .maybeSingle();

  if (orderError || !order) return jsonError("Pesanan tidak ditemukan.", 404);
  const record = order as PaymentOrderRecord;
  if (record.user_id !== userData.user.id) {
    return jsonError("Pesanan tidak ditemukan.", 404);
  }

  if (record.status === "paid") {
    return NextResponse.json({ ok: true, status: "paid" });
  }
  if (record.status !== "pending") {
    return NextResponse.json({ ok: true, status: record.status });
  }

  const config = getDuitkuConfig();
  if (!config) return jsonError("Pembayaran Duitku belum dikonfigurasi di server.", 503);

  const result = await checkDuitkuTransactionStatus(record.merchant_order_id, config);
  if (!result.ok) {
    console.error("[payments/status] gagal cek transaksi Duitku:", result.error);
    return NextResponse.json({ ok: false, status: "pending", error: result.error }, { status: 502 });
  }

  const status = paymentOrderStatusFromTransactionStatusCode(result.statusCode);
  if (status === "pending") {
    return NextResponse.json({ ok: true, status: "pending" });
  }

  if (status === "paid") {
    const paidAmount = Number(result.amount);
    if (!Number.isFinite(paidAmount) || Math.round(paidAmount) !== record.amount) {
      return jsonError("Nominal pembayaran tidak cocok dengan pesanan.", 400);
    }
  }

  const applied = await applyPaymentOrderStatus(admin, record, {
    status,
    resultCode: result.statusCode,
    reference: result.reference || null,
  });
  if (!applied.ok) {
    console.error("[payments/status] gagal menerapkan status pesanan:", applied.error);
    return jsonError(applied.error, 500);
  }

  return NextResponse.json({ ok: true, status });
}
