import test from "node:test";
import assert from "node:assert/strict";
import {
  formatDateID,
  formatMonthYear,
  formatPercent,
  formatRupiah,
  formatRupiahShort,
  monthRange,
  parseAmount,
} from "../src/lib/format";

test("parseAmount menerima format nominal umum", () => {
  assert.equal(parseAmount("25000"), 25000);
  assert.equal(parseAmount("25.000"), 25000);
  assert.equal(parseAmount("25rb"), 25000);
  assert.equal(parseAmount("25k"), 25000);
  assert.equal(parseAmount("1,5jt"), 1_500_000);
  assert.equal(parseAmount("1.5jt"), 1_500_000);
  assert.equal(parseAmount("Rp 8.000.000"), 8_000_000);
  assert.equal(parseAmount("1.234,56"), 1234.56);
});

test("parseAmount menolak input tidak valid", () => {
  assert.equal(parseAmount(""), null);
  assert.equal(parseAmount("0"), null);
  assert.equal(parseAmount("-5000"), null);
  assert.equal(parseAmount("abc"), null);
  assert.equal(parseAmount("12,345"), null);
  assert.equal(parseAmount("1.2345"), null);
  assert.equal(parseAmount("1000000000000000"), null);
});

test("formatter rupiah, persen, dan tanggal", () => {
  assert.equal(formatRupiah(8_000_000), "Rp8.000.000");
  assert.equal(formatRupiah(-10_000), "-Rp10.000");
  assert.equal(formatRupiah(10_000, { signed: true }), "+Rp10.000");
  assert.equal(formatRupiahShort(8_000_000), "Rp8 jt");
  assert.equal(formatRupiahShort(25_500_000), "Rp25,5 jt");
  assert.equal(formatPercent(37.5), "37,5%");
  assert.equal(formatPercent(null), "N/A");
  assert.equal(formatDateID("2026-12-20"), "20 Des 2026");
  assert.equal(formatMonthYear(2026, 12), "Desember 2026");
});

test("monthRange menangani akhir bulan dan tahun kabisat", () => {
  assert.deepEqual(monthRange(2024, 2), { start: "2024-02-01", end: "2024-02-29" });
  assert.deepEqual(monthRange(2025, 2), { start: "2025-02-01", end: "2025-02-28" });
  assert.deepEqual(monthRange(2026, 12), { start: "2026-12-01", end: "2026-12-31" });
});
