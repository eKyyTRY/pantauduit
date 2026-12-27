import type { SupabaseClient } from "@supabase/supabase-js";
import { isPlanCode, planRank } from "./entitlements";
import {
  addBillingPeriod,
  isRecurringBillingCycle,
  type PaymentOrderStatus,
} from "./payments";
import { storedBillingCycle } from "./pricing";

export interface PaymentOrderRecord {
  id: string;
  user_id: string;
  merchant_order_id: string;
  plan_code: string;
  billing_cycle: string;
  amount: number;
  status: string;
}

export interface PaymentOrderUpdate {
  status: PaymentOrderStatus;
  resultCode?: string | null;
  reference?: string | null;
  paymentCode?: string | null;
}

const TERMINAL_NON_PAID = new Set(["failed", "expired", "canceled"]);

export async function applyPaymentOrderStatus(
  admin: SupabaseClient,
  order: PaymentOrderRecord,
  update: PaymentOrderUpdate,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (order.status === "paid") return { ok: true };
  if (order.status === "refunded") {
    return { ok: false, error: "Pesanan sudah di-refund dan tidak dapat diubah." };
  }
  const isLifetimeCatat = order.plan_code === "catat";
  if (!isLifetimeCatat && !isRecurringBillingCycle(order.billing_cycle)) {
    return { ok: false, error: "Siklus pembayaran pesanan tidak valid." };
  }

  const now = new Date();
  const payload: Record<string, unknown> = {
    status: update.status,
    result_code: update.resultCode ?? null,
  };
  if (update.reference) payload.duitku_reference = update.reference;
  if (update.paymentCode) payload.payment_code = update.paymentCode;
  if (update.status === "paid") payload.paid_at = now.toISOString();

  // Transisi atomik: hanya satu pemanggil (webhook / status / admin) yang boleh mengubah status.
  let transition = admin.from("payment_orders").update(payload).eq("id", order.id);
  if (update.status === "paid") {
    transition = transition.neq("status", "paid").neq("status", "refunded");
  } else {
    transition = transition.eq("status", "pending");
  }
  const { data: transitioned, error: updateError } = await transition.select("id").maybeSingle();

  if (updateError) {
    return { ok: false, error: "Gagal memperbarui pesanan." };
  }
  if (!transitioned) {
    const { data: latest } = await admin
      .from("payment_orders")
      .select("status")
      .eq("id", order.id)
      .maybeSingle();
    const latestStatus = (latest as { status?: string } | null)?.status;
    if (latestStatus === "paid") return { ok: true };
    if (latestStatus === "refunded") {
      return { ok: false, error: "Pesanan sudah di-refund dan tidak dapat diubah." };
    }
    if (update.status !== "paid" && latestStatus && TERMINAL_NON_PAID.has(latestStatus)) {
      return { ok: true };
    }
    return { ok: false, error: "Status pesanan sudah berubah. Coba lagi." };
  }

  if (update.status !== "paid") {
    if (update.status === "failed" || update.status === "expired" || update.status === "canceled") {
      const { error: releaseError } = await admin.rpc("release_voucher_redemption", {
        p_order_id: order.id,
      });
      if (releaseError) {
        console.error("[payment-orders] gagal melepas voucher:", releaseError.message);
      }
    }
    return { ok: true };
  }

  const { data: existingSubscription } = await admin
    .from("subscriptions")
    .select("plan_code, current_period_end, status")
    .eq("user_id", order.user_id)
    .maybeSingle();

  const existingEnd = existingSubscription?.current_period_end
    ? new Date(existingSubscription.current_period_end)
    : null;
  const existingActive =
    existingSubscription?.status === "active" &&
    (!existingEnd || !Number.isFinite(existingEnd.getTime()) || existingEnd.getTime() > now.getTime());

  let subscriptionError: { message?: string } | null = null;
  if (isLifetimeCatat) {
    const rawExistingPlan = existingSubscription?.plan_code;
    const existingPlan = isPlanCode(rawExistingPlan) ? rawExistingPlan : "free";
    if (existingActive && planRank(existingPlan) > planRank("catat")) {
      // Pengguna masih punya paket lebih tinggi yang aktif; cukup catat pesanan terakhir.
      const { error } = await admin
        .from("subscriptions")
        .update({ last_order_id: order.merchant_order_id })
        .eq("user_id", order.user_id);
      subscriptionError = error;
    } else {
      const { error } = await admin.from("subscriptions").upsert(
        {
          user_id: order.user_id,
          plan_code: "catat",
          billing_cycle: storedBillingCycle("lifetime"),
          status: "active",
          current_period_start: now.toISOString(),
          current_period_end: null,
          last_order_id: order.merchant_order_id,
        },
        { onConflict: "user_id" },
      );
      subscriptionError = error;
    }
  } else {
    const cycle = isRecurringBillingCycle(order.billing_cycle) ? order.billing_cycle : "monthly";
    const periodStart = existingActive && existingEnd && existingEnd.getTime() > now.getTime() ? existingEnd : now;
    const periodEnd = addBillingPeriod(periodStart, cycle);
    const { error } = await admin.from("subscriptions").upsert(
      {
        user_id: order.user_id,
        plan_code: order.plan_code,
        billing_cycle: cycle,
        status: "active",
        current_period_start: periodStart.toISOString(),
        current_period_end: periodEnd.toISOString(),
        last_order_id: order.merchant_order_id,
      },
      { onConflict: "user_id" },
    );
    subscriptionError = error;
  }

  if (subscriptionError) {
    // Rollback agar pesanan tidak tercatat lunas tanpa langganan aktif.
    await admin
      .from("payment_orders")
      .update({ status: order.status, paid_at: null })
      .eq("id", order.id)
      .eq("status", "paid");
    return { ok: false, error: "Gagal mengaktifkan langganan." };
  }

  const { error: confirmError } = await admin.rpc("confirm_voucher_redemption", {
    p_order_id: order.id,
  });
  if (confirmError) {
    console.error("[payment-orders] gagal mengonfirmasi voucher:", confirmError.message);
  }
  return { ok: true };
}
