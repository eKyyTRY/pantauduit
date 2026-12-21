import test from "node:test";
import assert from "node:assert/strict";
import { safeNextPath } from "../src/lib/supabase/auth";

test("safeNextPath menerima semua prefix rute internal yang diizinkan", () => {
  const allowed = [
    "/dashboard",
    "/transactions",
    "/statistics",
    "/wallets",
    "/assets",
    "/investments",
    "/saving-goals",
    "/shared",
    "/join",
    "/assistant",
    "/reports",
    "/settings",
    "/onboarding",
    "/reset-password",
  ];
  for (const path of allowed) {
    assert.equal(safeNextPath(path), path, `path persis: ${path}`);
    assert.equal(safeNextPath(`${path}/detail`), `${path}/detail`, `path bersarang: ${path}`);
  }
});

test("safeNextPath mempertahankan query string dan hash pada path yang diizinkan", () => {
  assert.equal(safeNextPath("/transactions?type=expense"), "/transactions?type=expense");
  assert.equal(safeNextPath("/wallets/123#riwayat"), "/wallets/123#riwayat");
  assert.equal(safeNextPath("/investments/BBCA?range=1y"), "/investments/BBCA?range=1y");
  assert.equal(safeNextPath("/join/abc123"), "/join/abc123");
  assert.equal(safeNextPath("/dashboard?next=//evil.com"), "/dashboard?next=//evil.com");
});

test("safeNextPath menolak path di luar allowlist", () => {
  for (const path of [
    "/",
    "/login",
    "/loginAA",
    "/register",
    "/forgot-password",
    "/telegram-app",
    "/unknown",
    "/api/status",
    "/_next/static/chunks/app.js",
    "/dashboardXX",
    "/dashboard.evil",
    "/dashboard@evil.com",
    "/DASHBOARD",
    "dashboard",
    "./dashboard",
  ]) {
    assert.equal(safeNextPath(path), null, `seharusnya ditolak: ${path}`);
  }
});

test("safeNextPath menolak URL eksternal dan protocol-relative", () => {
  for (const value of [
    null,
    undefined,
    "",
    " ",
    " /dashboard",
    "https://evil.com",
    "http://evil.com/dashboard",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "//evil.com",
    "///evil.com",
    "//evil.com/dashboard",
  ]) {
    assert.equal(safeNextPath(value), null, `seharusnya ditolak: ${String(value)}`);
  }
});

test("safeNextPath menolak backslash, backslash ter-encode, dan karakter kontrol", () => {
  for (const value of [
    "/\\evil.com",
    "\\\\evil.com",
    "/dashboard\\@evil.com",
    "/%5Cevil.com",
    "/%5cevil.com",
    "/dashboard%5C..%5C..%5Cevil.com",
    "/dashboard?x=%5C",
    "/dashboard#%5c",
    "/\tevil.com",
    "/\nevil.com",
    "/\r\nevil.com",
    "/dashboard\r\nSet-Cookie: x=1",
    "/dashboard\u0000",
    "/dashboard\u007f",
  ]) {
    assert.equal(safeNextPath(value), null, `seharusnya ditolak: ${JSON.stringify(value)}`);
  }
});

test("safeNextPath menolak normalisasi dot-segment yang keluar allowlist", () => {
  for (const value of [
    "/..//evil.com",
    "/a/..//evil.com",
    "/dashboard/../login",
    "/dashboard/../loginAA",
    "/dashboard/..//evil.com",
    "/dashboard/%2e%2e/%2e%2e//evil.com",
    "/dashboard/../../../../etc/passwd",
    "/%2f%2fevil.com",
    "/dashboard%2f..%2f..%2f..%2fevil.com",
  ]) {
    assert.equal(safeNextPath(value), null, `seharusnya ditolak: ${value}`);
  }
});

test("safeNextPath menolak input yang terlalu panjang", () => {
  const prefix = "/dashboard/";
  const maxLength = 2048;
  assert.equal(safeNextPath(prefix + "a".repeat(maxLength - prefix.length))?.length, maxLength);
  assert.equal(safeNextPath(prefix + "a".repeat(maxLength - prefix.length + 1)), null);
});
