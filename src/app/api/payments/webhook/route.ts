import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getDuitkuConfig,
  verifyDuitkuCallback,
  type DuitkuCallbackPayload,
} from "@/lib/duitku";
import { applyPaymentOrderStatus, type PaymentOrderRecord } from "@/lib/payment-orders";
import { paymentOrderStatusFromResultCode } from "@/lib/payments";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { requestIp } from "@/lib/api/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function readPayload(request: Request): Promise<DuitkuCallbackPayload> {
  const contentType = request.headers.get("content-type") ?? "";
  let fields: Record<string, string> = {};

  if (contentType.includes("application/json")) {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (body) {
      fields = Object.fromEntries(
        Object.entries(body).map(([key, value]) => [key, value == null ? "" : String(value)]),
      );
    }
  } else {
    const raw = await request.text();
    fields = Object.fromEntries(new URLSearchParams(raw).entries());
  }

  return {
    merchantCode: fields.merchantCode ?? "",
    amount: fields.amount ?? "",
    merchantOrderId: fields.merchantOrderId ?? "",
    reference: fields.reference ?? "",
    paymentCode: fields.paymentCode ?? "",
    resultCode: fields.resultCode ?? "",
    publisherOrderId: fields.publisherOrderId ?? "",
    signature: fields.signature ?? "",
  };
}

export async function POST(request: Request) {
  const limit = checkRateLimit(`payments-webhook:${requestIp(request)}`, 120, 60_000);
  if (!limit.allowed) {
    return new NextResponse("Terlalu banyak permintaan", { status: 429 });
  }
  const config = getDuitkuConfig();
  if (!config) {
    return new NextResponse("Duitku belum dikonfigurasi", { status: 503 });
  }

  const payload = await readPayload(request);
  if (!payload.merchantOrderId || !payload.signature) {
    return new NextResponse("Payload callback tidak lengkap", { status: 400 });
  }
  if (payload.merchantCode !== config.merchantCode) {
    console.error("[payments/webhook] merchant tidak cocok:", payload.merchantCode);
    return new NextResponse("Merchant tidak cocok", { status: 400 });
  }
  if (!verifyDuitkuCallback(payload, config.apiKey)) {
    console.error("[payments/webhook] signature tidak valid untuk", payload.merchantOrderId);
    return new NextResponse("Signature tidak valid", { status: 401 });
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return new NextResponse("Supabase admin belum dikonfigurasi", { status: 503 });
  }

  const { data: order, error: orderError } = await admin
    .from("payment_orders")
    .select("id, user_id, merchant_order_id, plan_code, billing_cycle, amount, status")
    .eq("merchant_order_id", payload.merchantOrderId)
    .maybeSingle();

  if (orderError || !order) {
    return new NextResponse("Pesanan tidak ditemukan", { status: 404 });
  }

  const paidAmount = Number(payload.amount);
  if (!Number.isFinite(paidAmount) || Math.round(paidAmount) !== order.amount) {
    console.error("[payments/webhook] nominal tidak cocok:", payload.amount, order.amount);
    return new NextResponse("Nominal tidak cocok", { status: 400 });
  }

  if (order.status === "paid" || order.status === "refunded") {
    return new NextResponse("OK", { status: 200 });
  }

  const status = paymentOrderStatusFromResultCode(payload.resultCode);
  const applied = await applyPaymentOrderStatus(admin, order as PaymentOrderRecord, {
    status,
    resultCode: payload.resultCode,
    reference: payload.reference || null,
    paymentCode: payload.paymentCode || null,
  });

  if (!applied.ok) {
    console.error("[payments/webhook] gagal menerapkan status:", applied.error);
    return new NextResponse(applied.error, { status: 500 });
  }

  return new NextResponse("OK", { status: 200 });
}
