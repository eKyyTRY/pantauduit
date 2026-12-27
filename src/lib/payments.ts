import { addMonths, addYears } from "date-fns";
import {
  PRICING_TIERS,
  type BillingCycle,
  type PricingTier,
} from "./pricing";

export function isBillingCycle(value: string | null | undefined): value is BillingCycle {
  return value === "monthly" || value === "yearly" || value === "lifetime";
}

export function isRecurringBillingCycle(
  value: string | null | undefined,
): value is "monthly" | "yearly" {
  return value === "monthly" || value === "yearly";
}

export function findPaidTier(code: string | null | undefined): PricingTier | null {
  if (!code) return null;
  const tier = PRICING_TIERS.find((item) => item.code === code);
  if (!tier || (tier.monthlyPrice <= 0 && !tier.lifetime)) return null;
  return tier;
}

export function addBillingPeriod(start: Date, cycle: BillingCycle): Date {
  if (cycle === "lifetime") return start;
  return cycle === "yearly" ? addYears(start, 1) : addMonths(start, 1);
}

export type PaymentOrderStatus = "pending" | "paid" | "failed" | "expired" | "canceled";

export function paymentOrderStatusFromResultCode(resultCode: string): PaymentOrderStatus {
  return resultCode === "00" ? "paid" : "failed";
}

export function paymentOrderStatusFromTransactionStatusCode(statusCode: string): PaymentOrderStatus {
  if (statusCode === "00") return "paid";
  if (statusCode === "01") return "pending";
  if (statusCode === "02") return "canceled";
  return "failed";
}
