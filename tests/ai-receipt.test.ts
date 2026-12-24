import test from "node:test";
import assert from "node:assert/strict";
import {
  buildReceiptDraft,
  normalizeReceiptExtraction,
  validateReceiptImageDataUrl,
} from "../src/lib/ai/receipt";
import { todayISO } from "../src/lib/format";
import { makeStore } from "./helpers";

test("normalisasi hasil baca gambar memahami format rupiah dan tanggal", () => {
  const extraction = normalizeReceiptExtraction({
    document_type: "receipt",
    merchant: "  Alfamart   Sudirman ",
    date: "2026-12-24",
    total: "47.500",
    items: [
      { name: "Air mineral", amount: "5.000" },
      { name: "Roti", amount: "12.500" },
    ],
    suggested_type: "expense",
    suggested_category: "Belanja",
    suggested_wallet: "Bank",
    suggested_payment_method: "qris",
    confidence: "high",
  });

  assert.equal(extraction.merchant, "Alfamart Sudirman");
  assert.equal(extraction.total, 47_500);
  assert.equal(extraction.items.length, 2);
  assert.equal(extraction.items[0]?.amount, 5_000);
  assert.equal(extraction.suggested_payment_method, "qris");
  assert.equal(extraction.date, "2026-12-24");
});

test("tanggal struk di masa depan dibatasi ke hari ini", () => {
  const extraction = normalizeReceiptExtraction({
    document_type: "receipt",
    date: "2999-01-01",
    total: 10_000,
    suggested_type: "expense",
    confidence: "low",
  });
  assert.equal(extraction.date, todayISO());
});

test("tanggal struk lama dibatasi ke hari ini agar masuk riwayat berjalan", () => {
  const extraction = normalizeReceiptExtraction({
    document_type: "receipt",
    date: "2023-08-02",
    total: 70_000,
    suggested_type: "expense",
    confidence: "low",
  });
  assert.equal(extraction.date, todayISO());
});

test("draf transaksi memakai kategori, dompet, dan nominal dari struk", () => {
  const store = makeStore();
  const extraction = normalizeReceiptExtraction({
    document_type: "receipt",
    merchant: "Alfamart Sudirman",
    date: "2026-12-20",
    total: 47_500,
    suggested_type: "expense",
    suggested_category: "Belanja",
    suggested_wallet: "Bank",
    suggested_payment_method: "qris",
    confidence: "high",
  });
  const draft = buildReceiptDraft(store, extraction, { idempotencyKey: "idem-1" });
  assert.equal(draft.kind, "transaction");
  if (draft.kind !== "transaction") return;
  assert.equal(draft.idempotency_key, "idem-1");
  assert.equal(draft.payload.type, "expense");
  assert.equal(draft.payload.amount, 47_500);
  assert.equal(draft.payload.wallet_id, "w-bank");
  assert.equal(draft.payload.description, "Alfamart Sudirman");
  assert.equal(draft.payload.payment_method, "qris");
  assert.equal(draft.payload.category_id, "cat-exp-shopping");
  assert.equal(draft.payload.receipt_data_url, null);
});

test("gambar mutasi rekening menghasilkan draf ubah saldo dompet", () => {
  const store = makeStore();
  const extraction = normalizeReceiptExtraction({
    document_type: "bank_statement",
    merchant: "Bank",
    balance_amount: "1.250.000",
    suggested_type: "expense",
    suggested_wallet: "Bank",
    confidence: "medium",
  });
  const draft = buildReceiptDraft(store, extraction);
  assert.equal(draft.kind, "wallet_balance");
  if (draft.kind !== "wallet_balance") return;
  assert.equal(draft.target_id, "w-bank");
  assert.equal(draft.target_balance, 1_250_000);
});

test("struk tanpa nominal meminta klarifikasi dan tidak membuat draf transaksi", () => {
  const store = makeStore();
  const extraction = normalizeReceiptExtraction({
    document_type: "receipt",
    merchant: "Warung",
    suggested_type: "expense",
    confidence: "low",
  });
  const draft = buildReceiptDraft(store, extraction);
  assert.equal(draft.kind, "clarify");
});

test("validasi data URL gambar menolak PDF dan tipe lain", () => {
  const valid = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
  assert.equal(validateReceiptImageDataUrl(valid), null);
  assert.ok(validateReceiptImageDataUrl("data:application/pdf;base64,AAAA"));
  assert.ok(validateReceiptImageDataUrl("bukan-data-url"));
});

test("nominal dari caption dipakai saat angka di gambar tidak terbaca", () => {
  const store = makeStore();
  const extraction = normalizeReceiptExtraction({
    document_type: "receipt",
    merchant: "Alfamart",
    suggested_type: "expense",
    confidence: "low",
  });
  const draft = buildReceiptDraft(store, extraction, {
    caption: "catat pengeluaran 47rb Alfamart pakai BCA",
    idempotencyKey: "idem-caption",
  });
  assert.equal(draft.kind, "transaction");
  if (draft.kind !== "transaction") return;
  assert.equal(draft.payload.amount, 47_000);
  assert.equal(draft.payload.wallet_id, "w-bank");
  assert.match(draft.note ?? "", /keterangan/);
});

test("caption set saldo dipakai saat gambar mutasi tidak menampilkan saldo", () => {
  const store = makeStore();
  const extraction = normalizeReceiptExtraction({
    document_type: "bank_statement",
    suggested_type: "expense",
    confidence: "low",
  });
  const draft = buildReceiptDraft(store, extraction, { caption: "set saldo Bank 2jt" });
  assert.equal(draft.kind, "wallet_balance");
  if (draft.kind !== "wallet_balance") return;
  assert.equal(draft.target_id, "w-bank");
  assert.equal(draft.target_balance, 2_000_000);
});
