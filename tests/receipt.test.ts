import test from "node:test";
import assert from "node:assert/strict";
import { buildReceiptPdf, receiptFilename, receiptNumber } from "../src/lib/receipt";
import { addTx, makeStore } from "./helpers";

test("nomor struk deterministik dan nama file konsisten", () => {
  const store = makeStore();
  const tx = addTx(store, {
    id: "tx-demo-abc12345",
    type: "expense",
    amount: 125_000,
    wallet_id: "w-bank",
    occurred_at: "2026-12-20T12:00:00+07:00",
    description: "Makan siang",
  });
  assert.equal(receiptNumber(tx), "KW/202612/C12345");
  assert.equal(receiptFilename(tx), "PantauDuit_Struk_2026-12-20_C12345.pdf");
});

test("PDF struk dibuat untuk pengeluaran dan ditolak untuk transfer", () => {
  const store = makeStore();
  const expense = addTx(store, {
    type: "expense",
    amount: 85_000,
    wallet_id: "w-bank",
    description: "Kopi",
  });
  const pdf = new Uint8Array(buildReceiptPdf(store, expense));
  assert.equal(String.fromCharCode(...pdf.slice(0, 5)), "%PDF-");
  assert.ok(pdf.length > 500);

  const transfer = addTx(store, {
    type: "transfer",
    amount: 100_000,
    wallet_id: "w-bank",
    to_wallet_id: "w-cash",
  });
  assert.throws(() => buildReceiptPdf(store, transfer));
});

test("satu struk dapat memuat beberapa transaksi pengeluaran", () => {
  const store = makeStore();
  const first = addTx(store, {
    id: "tx-demo-11111111",
    type: "expense",
    amount: 45_000,
    wallet_id: "w-bank",
    occurred_at: "2026-12-19T09:00:00+07:00",
    description: "Sarapan",
  });
  const second = addTx(store, {
    id: "tx-demo-22222222",
    type: "expense",
    amount: 75_000,
    wallet_id: "w-bank",
    occurred_at: "2026-12-20T12:00:00+07:00",
    description: "Makan siang",
  });

  const pdf = new Uint8Array(buildReceiptPdf(store, [second, first]));
  assert.equal(String.fromCharCode(...pdf.slice(0, 5)), "%PDF-");
  assert.ok(pdf.length > 500);
  assert.notEqual(receiptNumber([second, first]), receiptNumber(first));
  assert.equal(receiptNumber([second, first]), receiptNumber([first, second]));
  assert.match(receiptFilename([second, first]), /^PantauDuit_Struk_2026-12-19_[A-Z0-9]{6}\.pdf$/);

  const income = addTx(store, {
    type: "income",
    amount: 500_000,
    wallet_id: "w-bank",
  });
  assert.throws(() => buildReceiptPdf(store, [first, income]));
  assert.throws(() => buildReceiptPdf(store, []));
});
