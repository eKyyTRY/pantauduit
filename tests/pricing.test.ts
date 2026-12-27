import test from "node:test";
import assert from "node:assert/strict";
import {
  ANNUAL_DISCOUNT_PERCENT,
  PRICING_TIERS,
  annualSavings,
  equivalentMonthly,
  planCheckoutHref,
  priceForTier,
  resolveBillingCycle,
} from "../src/lib/pricing";

test("tier pricing lengkap dan unik", () => {
  assert.deepEqual(
    PRICING_TIERS.map((tier) => tier.code),
    ["free", "catat", "pantau", "bareng"],
  );
  assert.equal(new Set(PRICING_TIERS.map((tier) => tier.name)).size, PRICING_TIERS.length);
  for (const tier of PRICING_TIERS) {
    assert.ok(tier.cardFeatures.length > 0, `${tier.code} harus punya fitur kartu`);
  }
});

test("harga tahunan berdiskon 12 persen dari bulanan", () => {
  for (const tier of PRICING_TIERS.filter((item) => item.monthlyPrice > 0)) {
    const expected = (tier.monthlyPrice * 12 * (100 - ANNUAL_DISCOUNT_PERCENT)) / 100;
    assert.ok(Math.abs(tier.yearlyPrice - expected) <= 100, `${tier.code} harus dekat ${expected}`);
    assert.ok(annualSavings(tier) > 0);
  }
});

test("paket gratis tidak berbayar di semua siklus", () => {
  const free = PRICING_TIERS.find((tier) => tier.code === "free");
  assert.ok(free);
  assert.equal(priceForTier(free, "monthly"), 0);
  assert.equal(priceForTier(free, "yearly"), 0);
  assert.equal(annualSavings(free), 0);
  assert.equal(planCheckoutHref(free, "yearly"), "/register");
});

test("helper harga dan checkout paket berbayar", () => {
  const pantau = PRICING_TIERS.find((tier) => tier.code === "pantau");
  assert.ok(pantau);
  assert.equal(priceForTier(pantau, "monthly"), 24_900);
  assert.equal(priceForTier(pantau, "yearly"), 262_900);
  assert.equal(equivalentMonthly(pantau), 21_908);
  assert.equal(annualSavings(pantau), 35_900);
  assert.equal(planCheckoutHref(pantau, "monthly"), "/checkout?plan=pantau&billing=monthly");
  assert.equal(planCheckoutHref(pantau, "yearly"), "/checkout?plan=pantau&billing=yearly");
  assert.equal(resolveBillingCycle(pantau, "lifetime"), null);
});

test("paket Catat sekali bayar untuk akses selamanya", () => {
  const catat = PRICING_TIERS.find((tier) => tier.code === "catat");
  const pantau = PRICING_TIERS.find((tier) => tier.code === "pantau");
  assert.ok(catat);
  assert.ok(pantau);
  assert.equal(catat.lifetime, true);
  assert.equal(catat.lifetimePrice, 99_000);
  assert.equal(priceForTier(catat, "lifetime"), 99_000);
  assert.equal(priceForTier(catat, "monthly"), 99_000);
  assert.equal(annualSavings(catat), 0);
  assert.equal(equivalentMonthly(catat), 0);
  assert.equal(planCheckoutHref(catat, "lifetime"), "/checkout?plan=catat&billing=lifetime");
  assert.equal(resolveBillingCycle(catat, "lifetime"), "lifetime");
  assert.equal(resolveBillingCycle(catat, "monthly"), "lifetime");
  assert.equal(resolveBillingCycle(catat, "yearly"), "lifetime");
  assert.equal(resolveBillingCycle(catat, null), "lifetime");
});
