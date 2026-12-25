export type VoucherDiscountType = "percent" | "fixed";
export type VoucherPlanScope = "catat" | "pantau" | "bareng";
export type VoucherCycleScope = "monthly" | "yearly";

export interface VoucherEligibilityRecord {
  is_active: boolean;
  applies_to_plan: string | null;
  applies_to_cycle: string | null;
  valid_from: string | null;
  valid_until: string | null;
}

export interface VoucherEligibilityInput {
  planCode: string;
  billingCycle: string;
  now?: Date;
}

export function normalizeVoucherCode(code: string): string {
  return code.trim().toUpperCase();
}

export function isValidVoucherCode(code: string): boolean {
  return /^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(code);
}

export function calculateVoucherDiscount(input: {
  discountType: VoucherDiscountType;
  discountValue: number;
  originalAmount: number;
}): number {
  const { discountType, discountValue, originalAmount } = input;
  if (!Number.isFinite(originalAmount) || originalAmount <= 0) return 0;
  if (!Number.isFinite(discountValue) || discountValue <= 0) return 0;
  const amount = Math.round(originalAmount);
  if (discountType === "percent") {
    const percent = Math.min(100, Math.floor(discountValue));
    return Math.min(amount, Math.floor((amount * percent) / 100));
  }
  return Math.min(amount, Math.floor(discountValue));
}

export function voucherFinalAmount(originalAmount: number, discountAmount: number): number {
  return Math.max(0, Math.round(originalAmount) - Math.max(0, Math.round(discountAmount)));
}

export function voucherEligibilityError(
  voucher: VoucherEligibilityRecord,
  input: VoucherEligibilityInput,
): string | null {
  const now = input.now ?? new Date();
  if (!voucher.is_active) return "Kode voucher tidak ditemukan atau tidak aktif.";
  if (voucher.valid_from && now.getTime() < new Date(voucher.valid_from).getTime()) {
    return "Voucher belum berlaku.";
  }
  if (voucher.valid_until && now.getTime() > new Date(voucher.valid_until).getTime()) {
    return "Voucher sudah tidak berlaku.";
  }
  if (voucher.applies_to_plan && voucher.applies_to_plan !== input.planCode) {
    return "Voucher tidak berlaku untuk paket ini.";
  }
  if (voucher.applies_to_cycle && voucher.applies_to_cycle !== input.billingCycle) {
    return "Voucher tidak berlaku untuk siklus pembayaran ini.";
  }
  return null;
}

export function voucherDiscountLabel(discountType: VoucherDiscountType, discountValue: number): string {
  if (discountType === "percent") return `${discountValue}%`;
  return `Rp${discountValue.toLocaleString("id-ID")}`;
}
