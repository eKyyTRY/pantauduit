import test from "node:test";
import assert from "node:assert/strict";
import { buildReceiptDraft, normalizeReceiptExtraction } from "../src/lib/ai/receipt";
import {
  formatReceiptConfirmation,
  RECEIPT_CONFIRM_KEYBOARD,
  reviseReceiptDraft,
} from "../src/lib/telegram-receipt";
import { makeStore } from "./helpers";

function sampleDraft() {
  const store = makeStore();
  const extraction = normalizeReceiptExtraction({
    document_type: "receipt",
    merchant: "Alfamart Sudirman",
    date: "2026-12-20",
    total: 47_500,
    items: [{ name: "Air mineral", amount: 5_000 }],
    suggested_type: "expense",
    suggested_category: "Belanja",
    suggested_wallet: "Bank",
    confidence: "high",
  });
  return { store, draft: buildReceiptDraft(store, extraction, { idempotencyKey: "idem-tg" }) };
}

test("pesan konfirmasi struk memuat ringkasan dan tombol aksi", () => {
  const { draft } = sampleDraft();
  const text = formatReceiptConfirmation(draft);
  assert.match(text, /Pengeluaran Rp47\.500/);
  assert.match(text, /Alfamart Sudirman/);
  assert.match(text, /Tekan Simpan/);
  const buttons = RECEIPT_CONFIRM_KEYBOARD.flat().map((button) => button.callback_data);
  assert.deepEqual(buttons, ["rcpt:save", "rcpt:edit", "rcpt:cancel", "rcpt:save_nophoto"]);
});

test("koreksi teks mengubah nominal dan kategori draf transaksi", () => {
  const { store, draft } = sampleDraft();
  const revised = reviseReceiptDraft(store, draft, "pengeluaran 52000 Makanan pakai Tunai");
  assert.equal(revised.ok, true);
  if (!revised.ok) return;
  assert.equal(revised.draft.kind, "transaction");
  if (revised.draft.kind !== "transaction") return;
  assert.equal(revised.draft.payload.amount, 52_000);
  assert.equal(revised.draft.payload.wallet_id, "w-cash");
  assert.equal(revised.draft.payload.category_id, "cat-exp-food");
  assert.match(revised.draft.summary, /Rp52\.000/);
  assert.match(revised.draft.summary, /Tunai/);
});

test("koreksi saldo dompet memakai perintah set saldo", () => {
  const store = makeStore();
  const extraction = normalizeReceiptExtraction({
    document_type: "bank_statement",
    balance_amount: 1_250_000,
    suggested_wallet: "Bank",
    confidence: "medium",
  });
  const draft = buildReceiptDraft(store, extraction);
  assert.equal(draft.kind, "wallet_balance");
  const revised = reviseReceiptDraft(store, draft, "set saldo Tunai 900rb");
  assert.equal(revised.ok, true);
  if (!revised.ok) return;
  assert.equal(revised.draft.kind, "wallet_balance");
  if (revised.draft.kind !== "wallet_balance") return;
  assert.equal(revised.draft.target_id, "w-cash");
  assert.equal(revised.draft.target_balance, 900_000);
});

test("koreksi yang tidak dikenali mengembalikan petunjuk", () => {
  const { store, draft } = sampleDraft();
  const revised = reviseReceiptDraft(store, draft, "halo apa kabar");
  assert.equal(revised.ok, false);
  if (revised.ok) return;
  assert.match(revised.text, /Koreksi belum terbaca/);
});
