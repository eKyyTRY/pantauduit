import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateVoucherDiscount,
  isValidVoucherCode,
  normalizeVoucherCode,
  voucherEligibilityError,
  voucherFinalAmount,
} from "../src/lib/vouchers";

test("normalizeVoucherCode dan isValidVoucherCode memvalidasi format kode", () => {
  assert.equal(normalizeVoucherCode("  hemat50 "), "HEMAT50");
  assert.equal(isValidVoucherCode("HEMAT50"), true);
  assert.equal(isValidVoucherCode("PROMO-2026_01"), true);
  assert.equal(isValidVoucherCode("AB"), false);
  assert.equal(isValidVoucherCode("PAKAI SPASI"), false);
  assert.equal(isValidVoucherCode(""), false);
});

test("calculateVoucherDiscount menghitung persen dan nominal tanpa melebihi harga", () => {
  assert.equal(
    calculateVoucherDiscount({ discountType: "percent", discountValue: 50, originalAmount: 24_900 }),
    12_450,
  );
  assert.equal(
    calculateVoucherDiscount({ discountType: "percent", discountValue: 100, originalAmount: 9_900 }),
    9_900,
  );
  assert.equal(
    calculateVoucherDiscount({ discountType: "percent", discountValue: 15, originalAmount: 9_900 }),
    1_485,
  );
  assert.equal(
    calculateVoucherDiscount({ discountType: "fixed", discountValue: 50_000, originalAmount: 24_900 }),
    24_900,
  );
  assert.equal(
    calculateVoucherDiscount({ discountType: "fixed", discountValue: 10_000, originalAmount: 24_900 }),
    10_000,
  );
  assert.equal(calculateVoucherDiscount({ discountType: "fixed", discountValue: 0, originalAmount: 24_900 }), 0);
  assert.equal(calculateVoucherDiscount({ discountType: "percent", discountValue: 10, originalAmount: 0 }), 0);
});

test("voucherFinalAmount tidak pernah negatif", () => {
  assert.equal(voucherFinalAmount(24_900, 12_450), 12_450);
  assert.equal(voucherFinalAmount(9_900, 9_900), 0);
  assert.equal(voucherFinalAmount(9_900, 20_000), 0);
});

test("voucherEligibilityError memeriksa status, masa berlaku, paket, dan siklus", () => {
  const base = {
    is_active: true,
    applies_to_plan: null,
    applies_to_cycle: null,
    valid_from: null,
    valid_until: null,
  };
  const now = new Date("2026-12-25T10:00:00+07:00");
  assert.equal(voucherEligibilityError(base, { planCode: "pantau", billingCycle: "monthly", now }), null);
  assert.equal(
    voucherEligibilityError({ ...base, is_active: false }, { planCode: "pantau", billingCycle: "monthly", now }),
    "Kode voucher tidak ditemukan atau tidak aktif.",
  );
  assert.equal(
    voucherEligibilityError(
      { ...base, valid_until: "2026-12-24T00:00:00+07:00" },
      { planCode: "pantau", billingCycle: "monthly", now },
    ),
    "Voucher sudah tidak berlaku.",
  );
  assert.equal(
    voucherEligibilityError(
      { ...base, valid_from: "2026-12-26T00:00:00+07:00" },
      { planCode: "pantau", billingCycle: "monthly", now },
    ),
    "Voucher belum berlaku.",
  );
  assert.equal(
    voucherEligibilityError(
      { ...base, applies_to_plan: "catat" },
      { planCode: "pantau", billingCycle: "monthly", now },
    ),
    "Voucher tidak berlaku untuk paket ini.",
  );
  assert.equal(
    voucherEligibilityError(
      { ...base, applies_to_cycle: "yearly" },
      { planCode: "pantau", billingCycle: "monthly", now },
    ),
    "Voucher tidak berlaku untuk siklus pembayaran ini.",
  );
});
