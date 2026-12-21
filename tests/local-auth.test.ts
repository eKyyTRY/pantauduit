import test from "node:test";
import assert from "node:assert/strict";
import { pbkdf2Sync } from "node:crypto";
import {
  createLocalPasswordCredential,
  defaultLocalAccountIterations,
  findLocalAccount,
  isLegacyPasswordCredential,
  localStoreKey,
  normalizeLocalEmail,
  parseLocalAccounts,
  verifyLocalPassword,
} from "../src/lib/local-auth";

test("kredensial lokal memakai salt acak dan tidak menyimpan kata sandi mentah", async () => {
  const first = await createLocalPasswordCredential("rahasia123");
  const second = await createLocalPasswordCredential("rahasia123");
  assert.notEqual(first.salt, second.salt);
  assert.notEqual(first.passwordHash, second.passwordHash);
  assert.ok(!first.passwordHash.includes("rahasia123"));
  assert.equal(first.algorithm, "argon2id");
  assert.equal(first.iterations, defaultLocalAccountIterations());
  assert.equal(isLegacyPasswordCredential(first), false);
  assert.equal(await verifyLocalPassword("rahasia123", first), true);
  assert.equal(await verifyLocalPassword("rahasia124", first), false);
});

test("kredensial PBKDF2 lama tetap dapat diverifikasi dan ditandai legacy", async () => {
  const salt = Buffer.from("0123456789abcdef");
  const hash = pbkdf2Sync("rahasia123", salt, 150_000, 32, "sha256");
  const legacy = {
    algorithm: "pbkdf2" as const,
    salt: salt.toString("base64"),
    passwordHash: hash.toString("base64"),
    iterations: 150_000,
  };
  assert.equal(isLegacyPasswordCredential(legacy), true);
  assert.equal(await verifyLocalPassword("rahasia123", legacy), true);
  assert.equal(await verifyLocalPassword("rahasia124", legacy), false);
});

test("verifikasi menolak hash rusak", async () => {
  assert.equal(await verifyLocalPassword("rahasia123", { salt: "x", passwordHash: "y" }), false);
});

test("email dinormalisasi dan key store terpisah per akun", () => {
  assert.equal(normalizeLocalEmail("  Eky@Example.COM "), "eky@example.com");
  const first = localStoreKey("Eky@example.com");
  const second = localStoreKey("teman@example.com");
  assert.notEqual(first, second);
  assert.equal(first, localStoreKey("eky@example.com"));
  assert.ok(first.includes(encodeURIComponent("eky@example.com")));
});

test("registry akun menolak duplikat dan data rusak", () => {
  const accounts = parseLocalAccounts(
    JSON.stringify([
      { email: "Eky@Example.com", name: "Eky", salt: "s", passwordHash: "h", iterations: 10 },
      { email: "eky@example.com", name: "Duplikat", salt: "s", passwordHash: "h", iterations: 10 },
      { email: "tanpa-hash@example.com", name: "" },
      { email: "rusak@example.com", salt: "s", passwordHash: "h", iterations: -1 },
      null,
      "string",
    ]),
  );
  assert.deepEqual(
    accounts.map((account) => account.email),
    ["eky@example.com", "tanpa-hash@example.com", "rusak@example.com"],
  );
  assert.equal(accounts[0].name, "Eky");
  assert.equal(accounts[1].passwordHash, null);
  assert.equal(accounts[1].name, "tanpa-hash");
  assert.equal(accounts[2].iterations, 150_000);
  assert.equal(accounts[2].algorithm, "pbkdf2");
  assert.equal(isLegacyPasswordCredential(accounts[2]), true);
  assert.equal(findLocalAccount(accounts, "RUSAK@example.com")?.email, "rusak@example.com");
  assert.deepEqual(parseLocalAccounts("bukan json"), []);
});
