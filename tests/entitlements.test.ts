import test from "node:test";
import assert from "node:assert/strict";
import {
  featureMessage,
  getPlanEntitlements,
  hasCapacity,
  isPlanCode,
  isUnlimited,
  limitLabel,
  limitMessage,
  monthlyQuotaMessage,
  PLAN_NAMES,
} from "../src/lib/entitlements";
import { resolvePlanFromSubscription } from "../src/lib/subscriptions";

test("paket Gratis dibatasi ketat", () => {
  const e = getPlanEntitlements("free");
  assert.equal(e.maxWallets, 1);
  assert.equal(e.maxBudgets, 1);
  assert.equal(e.maxGoals, 1);
  assert.equal(e.maxAssets, 0);
  assert.equal(e.maxStocks, 0);
  assert.equal(e.maxWatchlist, 0);
  assert.equal(e.maxReminders, 0);
  assert.equal(e.telegramAccess, false);
  assert.equal(e.aiMessagesPerMonth, 0);
  assert.equal(e.receiptScansPerMonth, 0);
  assert.equal(e.portfolioTransactions, false);
  assert.equal(e.dividends, false);
  assert.equal(e.reportDownloads, false);
  assert.equal(e.advancedAnalytics, false);
  assert.equal(e.advancedReports, false);
  assert.equal(e.sharedSpace, false);
});

test("paket Catat: 3 dompet, 5 anggaran, 3 target, 10 aset, 5 saham, 10 watchlist, 5 pengingat, AI 20, tanpa scan", () => {
  const e = getPlanEntitlements("catat");
  assert.equal(e.maxWallets, 3);
  assert.equal(e.maxBudgets, 5);
  assert.equal(e.maxGoals, 3);
  assert.equal(e.maxAssets, 10);
  assert.equal(e.maxStocks, 5);
  assert.equal(e.maxWatchlist, 10);
  assert.equal(e.maxReminders, 5);
  assert.equal(e.telegramAccess, true);
  assert.equal(e.aiMessagesPerMonth, 20);
  assert.equal(e.receiptScansPerMonth, 0);
  assert.equal(e.portfolioTransactions, true);
  assert.equal(e.dividends, false);
  assert.equal(e.reportDownloads, true);
  assert.equal(e.advancedAnalytics, false);
  assert.equal(e.sharedSpace, false);
});

test("paket Pantau: tanpa batas aset, AI 300, scan 50, dividen dan analitik lanjutan", () => {
  const e = getPlanEntitlements("pantau");
  assert.equal(isUnlimited(e.maxWallets), true);
  assert.equal(isUnlimited(e.maxAssets), true);
  assert.equal(isUnlimited(e.maxStocks), true);
  assert.equal(e.aiMessagesPerMonth, 300);
  assert.equal(e.telegramAccess, true);
  assert.equal(e.receiptScansPerMonth, 50);
  assert.equal(e.dividends, true);
  assert.equal(e.advancedAnalytics, true);
  assert.equal(e.advancedReports, true);
  assert.equal(e.sharedSpace, false);
});

test("paket Bareng: semua tanpa batas + ruang bersama 5 anggota", () => {
  const e = getPlanEntitlements("bareng");
  assert.equal(isUnlimited(e.aiMessagesPerMonth), true);
  assert.equal(isUnlimited(e.receiptScansPerMonth), true);
  assert.equal(isUnlimited(e.maxWallets), true);
  assert.equal(e.telegramAccess, true);
  assert.equal(e.sharedSpace, true);
  assert.equal(e.maxSharedMembers, 5);
});

test("fallback paket tidak dikenal ke Gratis dan helper kapasitas", () => {
  assert.equal(isPlanCode("free"), true);
  assert.equal(isPlanCode("enterprise"), false);
  assert.equal(getPlanEntitlements("enterprise").plan, "free");
  assert.equal(getPlanEntitlements(null).plan, "free");
  assert.equal(hasCapacity(0, 1), true);
  assert.equal(hasCapacity(1, 1), false);
  assert.equal(hasCapacity(999, Number.POSITIVE_INFINITY), true);
  assert.equal(limitLabel(Number.POSITIVE_INFINITY), "tanpa batas");
  assert.equal(limitLabel(5), "5");
  assert.match(limitMessage(getPlanEntitlements("catat"), "dompet aktif", 3), /Catat dibatasi 3 dompet aktif/);
  assert.match(featureMessage(getPlanEntitlements("free"), "AI Assistant"), /tidak tersedia di paket Gratis/);
  assert.match(monthlyQuotaMessage(getPlanEntitlements("catat"), "AI Assistant", 20), /20 per bulan/);
  assert.equal(PLAN_NAMES.bareng, "Bareng");
});

test("Catat berlaku selamanya dan Pantau/Bareng fallback ke Catat", () => {
  const future = new Date(Date.now() + 86_400_000).toISOString();
  const past = "2020-01-01T00:00:00.000Z";
  assert.equal(resolvePlanFromSubscription(null), "free");
  assert.equal(resolvePlanFromSubscription({ plan_code: "free", status: "active" }), "free");
  assert.equal(
    resolvePlanFromSubscription({ plan_code: "catat", status: "active", current_period_end: null }),
    "catat",
  );
  assert.equal(
    resolvePlanFromSubscription({ plan_code: "catat", status: "expired", current_period_end: past }),
    "catat",
  );
  assert.equal(
    resolvePlanFromSubscription({ plan_code: "pantau", status: "active", current_period_end: future }),
    "pantau",
  );
  assert.equal(
    resolvePlanFromSubscription({ plan_code: "pantau", status: "active", current_period_end: past }),
    "catat",
  );
  assert.equal(
    resolvePlanFromSubscription({ plan_code: "bareng", status: "canceled", current_period_end: null }),
    "catat",
  );
});
