import test from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import {
  buildMerchantOrderId,
  duitkuCallbackSignature,
  duitkuInvoiceSignature,
  duitkuTransactionStatusSignature,
  verifyDuitkuCallback,
  type DuitkuCallbackPayload,
} from "../src/lib/duitku";
import {
  addBillingPeriod,
  findPaidTier,
  isBillingCycle,
  paymentOrderStatusFromResultCode,
  paymentOrderStatusFromTransactionStatusCode,
} from "../src/lib/payments";

test("signature invoice Duitku memakai HMAC-SHA256 dari merchantCode + timestamp + sha256(body)", () => {
  const body = {
    paymentAmount: 24900,
    merchantOrderId: "PD-TEST-1",
    productDetails: "PantauDuit Pantau - Bulanan (1 bulan)",
    email: "pengguna@example.com",
    callbackUrl: "https://pantauduit.web.id/api/payments/webhook",
    returnUrl: "https://pantauduit.web.id/checkout/status?order=PD-TEST-1",
  };
  const merchantCode = "DS40917";
  const timestamp = "1773728479616";
  const apiKey = "sandbox-key";
  const bodyHash = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  const expected = createHmac("sha256", apiKey)
    .update(`${merchantCode}${timestamp}${bodyHash}`)
    .digest("hex");

  const actual = duitkuInvoiceSignature({ merchantCode, timestamp, body, apiKey });
  assert.equal(actual, expected);
  assert.notEqual(actual, duitkuInvoiceSignature({ merchantCode, timestamp, body: { ...body, paymentAmount: 1 }, apiKey }));
});

test("verifikasi callback Duitku menerima signature valid dan menolak yang diubah", () => {
  const apiKey = "sandbox-key";
  const base: Omit<DuitkuCallbackPayload, "signature"> = {
    merchantCode: "DS40917",
    amount: "24900",
    merchantOrderId: "PD-TEST-1",
    reference: "DS40917REF",
    paymentCode: "BC",
    resultCode: "00",
    publisherOrderId: "PUB123",
  };
  const signature = duitkuCallbackSignature(base, apiKey);
  assert.equal(verifyDuitkuCallback({ ...base, signature }, apiKey), true);
  assert.equal(verifyDuitkuCallback({ ...base, signature, amount: "1" }, apiKey), false);
  assert.equal(verifyDuitkuCallback({ ...base, signature: "deadbeef" }, apiKey), false);
  assert.equal(
    verifyDuitkuCallback({ ...base, signature: duitkuCallbackSignature({ ...base, resultCode: "01" }, apiKey) }, apiKey),
    false,
  );
});

test("merchant order id Duitku unik dan sesuai batas panjang", () => {
  const first = buildMerchantOrderId(1_700_000_000_000);
  const second = buildMerchantOrderId(1_700_000_000_000);
  assert.match(first, /^PD-[0-9A-Z]+-[0-9A-F]{8}$/);
  assert.ok(first.length <= 50);
  assert.notEqual(first, second);
});

test("helper paket berbayar dan periode langganan", () => {
  assert.equal(findPaidTier("free"), null);
  assert.equal(findPaidTier("pantau")?.code, "pantau");
  assert.equal(findPaidTier("catat")?.code, "catat");
  assert.equal(findPaidTier("tidak-ada"), null);
  assert.equal(isBillingCycle("monthly"), true);
  assert.equal(isBillingCycle("yearly"), true);
  assert.equal(isBillingCycle("lifetime"), true);
  assert.equal(isBillingCycle("weekly"), false);

  const start = new Date("2026-12-25T00:00:00.000Z");
  assert.equal(addBillingPeriod(start, "monthly").toISOString(), "2027-01-25T00:00:00.000Z");
  assert.equal(addBillingPeriod(start, "yearly").toISOString(), "2027-12-25T00:00:00.000Z");
  assert.equal(addBillingPeriod(start, "lifetime").toISOString(), start.toISOString());
});

test("resultCode callback Duitku menentukan status pesanan", () => {
  assert.equal(paymentOrderStatusFromResultCode("00"), "paid");
  assert.equal(paymentOrderStatusFromResultCode("01"), "failed");
  assert.equal(paymentOrderStatusFromResultCode("02"), "failed");
});

test("signature transactionStatus Duitku memakai HMAC-SHA256 merchantCode + merchantOrderId", () => {
  const expected = createHmac("sha256", "sandbox-key")
    .update("DS40917PD-TEST-1")
    .digest("hex");
  assert.equal(duitkuTransactionStatusSignature("DS40917", "PD-TEST-1", "sandbox-key"), expected);
});

test("statusCode transactionStatus Duitku dipetakan ke status pesanan", () => {
  assert.equal(paymentOrderStatusFromTransactionStatusCode("00"), "paid");
  assert.equal(paymentOrderStatusFromTransactionStatusCode("01"), "pending");
  assert.equal(paymentOrderStatusFromTransactionStatusCode("02"), "canceled");
  assert.equal(paymentOrderStatusFromTransactionStatusCode("99"), "failed");
});
