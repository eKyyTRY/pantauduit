import test from "node:test";
import assert from "node:assert/strict";
import { safeNextPath } from "../src/lib/supabase/auth";

test("safeNextPath menerima path internal", () => {
  assert.equal(safeNextPath("/dashboard"), "/dashboard");
  assert.equal(safeNextPath("/transactions?type=expense"), "/transactions?type=expense");
  assert.equal(safeNextPath("/wallets/123#riwayat"), "/wallets/123#riwayat");
  assert.equal(safeNextPath("/investments/BBCA"), "/investments/BBCA");
  assert.equal(safeNextPath("/join/abc123"), "/join/abc123");
  assert.equal(safeNextPath("/onboarding"), "/onboarding");
  assert.equal(safeNextPath("/reset-password"), "/reset-password");
});

test("safeNextPath menolak path di luar allowlist", () => {
  assert.equal(safeNextPath("/loginAA"), null);
  assert.equal(safeNextPath("/login"), null);
  assert.equal(safeNextPath("/dashboardXX"), null);
  assert.equal(safeNextPath("/unknown"), null);
  assert.equal(safeNextPath("/"), null);
});

test("safeNextPath menolak URL eksternal dan backslash", () => {
  assert.equal(safeNextPath(null), null);
  assert.equal(safeNextPath(""), null);
  assert.equal(safeNextPath("https://evil.com"), null);
  assert.equal(safeNextPath("javascript:alert(1)"), null);
  assert.equal(safeNextPath("//evil.com"), null);
  assert.equal(safeNextPath("/\\evil.com"), null);
  assert.equal(safeNextPath("/%5Cevil.com"), null);
  assert.equal(safeNextPath("/%5cevil.com"), null);
  assert.equal(safeNextPath("/\tevil.com"), null);
  assert.equal(safeNextPath("/\nevil.com"), null);
});

test("safeNextPath menolak path yang dinormalisasi menjadi protocol-relative", () => {
  assert.equal(safeNextPath("/..//evil.com"), null);
  assert.equal(safeNextPath("/a/..//evil.com"), null);
});
