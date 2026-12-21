import { jsPDF } from "jspdf";
import type { AppStore, Transaction } from "./types";
import {
  datePart,
  formatDateID,
  formatDateTimeID,
  formatRupiah,
} from "./format";
import { PAYMENT_METHOD_LABELS } from "./validation";

const INK: [number, number, number] = [15, 23, 42];
const MUTED: [number, number, number] = [100, 116, 139];
const EMERALD: [number, number, number] = [16, 185, 129];
const LINE: [number, number, number] = [226, 232, 240];

type ReceiptInput = Transaction | Transaction[];

function normalizeTransactions(input: ReceiptInput): Transaction[] {
  const transactions = Array.isArray(input) ? [...input] : [input];
  if (transactions.length === 0) {
    throw new Error("Tidak ada transaksi yang dipilih untuk struk.");
  }
  if (transactions.some((transaction) => transaction.type !== "expense")) {
    throw new Error("Struk hanya tersedia untuk transaksi pengeluaran.");
  }
  return transactions.sort(
    (a, b) => a.occurred_at.localeCompare(b.occurred_at) || a.id.localeCompare(b.id),
  );
}

function singleSuffix(transaction: Transaction): string {
  return transaction.id.replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase().padStart(6, "0");
}

function combinedSuffix(transactions: Transaction[]): string {
  let hash = 2166136261;
  for (const transaction of transactions) {
    for (const char of transaction.id) {
      hash ^= char.charCodeAt(0);
      hash = Math.imul(hash, 16777619);
    }
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(6, "0").slice(-6);
}

export function receiptNumber(input: ReceiptInput): string {
  const transactions = normalizeTransactions(input);
  const period = datePart(transactions[0].occurred_at).slice(0, 7).replace("-", "");
  const suffix =
    transactions.length === 1 ? singleSuffix(transactions[0]) : combinedSuffix(transactions);
  return `KW/${period}/${suffix}`;
}

export function receiptFilename(input: ReceiptInput): string {
  const transactions = normalizeTransactions(input);
  const date = datePart(transactions[0].occurred_at);
  const suffix =
    transactions.length === 1 ? singleSuffix(transactions[0]) : combinedSuffix(transactions);
  return `PantauDuit_Struk_${date}_${suffix}.pdf`;
}

function drawHeader(
  doc: jsPDF,
  store: AppStore,
  transactions: Transaction[],
  pageWidth: number,
  margin: number,
  y: number,
  continued: boolean,
): number {
  doc.setFillColor(...EMERALD);
  doc.rect(0, 0, pageWidth, 5, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...EMERALD);
  doc.text("PantauDuit", margin, y);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...INK);
  doc.text(continued ? "STRUK PENGELUARAN (LANJUTAN)" : "STRUK PENGELUARAN", pageWidth - margin, y, {
    align: "right",
  });

  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(`No. ${receiptNumber(transactions)}`, margin, y);
  doc.text(`Dicetak ${formatDateTimeID(new Date().toISOString())}`, pageWidth - margin, y, {
    align: "right",
  });

  y += 18;
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.7);
  doc.line(margin, y, pageWidth - margin, y);
  y += 20;

  if (!continued) {
    const payerName = store.profile.full_name || "Pengguna PantauDuit";
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...INK);
    doc.text(payerName, margin, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text("Pembayar", margin, y + 12);
    if (store.is_demo) {
      doc.setTextColor(...MUTED);
      doc.text("Data contoh - bukan transaksi nyata", margin, y + 24);
    }
    y += store.is_demo ? 44 : 32;
  }

  return y;
}

function drawFooter(doc: jsPDF, transactions: Transaction[], pageWidth: number, margin: number, contentWidth: number, y: number) {
  y += 24;
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.7);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  const notes = doc.splitTextToSize(
    "Dokumen ini dibuat manual oleh pengguna PantauDuit sebagai bukti pencatatan internal dan bukan bukti pembayaran resmi dari merchant.",
    contentWidth,
  );
  doc.text(notes, margin, y);

  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFontSize(8);
  doc.text("Dibuat oleh PantauDuit", margin, pageHeight - 24);
  doc.text(receiptNumber(transactions), pageWidth - margin, pageHeight - 24, { align: "right" });
}

function buildSingleReceipt(
  doc: jsPDF,
  store: AppStore,
  transaction: Transaction,
  pageWidth: number,
  margin: number,
  contentWidth: number,
): void {
  let y = drawHeader(doc, store, [transaction], pageWidth, margin, 40, false);

  const wallet = store.wallets.find((item) => item.id === transaction.wallet_id);
  const category = store.categories.find((item) => item.id === transaction.category_id);

  const row = (label: string, value: string) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text(label, margin, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...INK);
    const lines = doc.splitTextToSize(value, contentWidth - 110);
    doc.text(lines, pageWidth - margin, y, { align: "right" });
    y += Math.max(16, lines.length * 12 + 4);
  };

  row("Tanggal", formatDateID(transaction.occurred_at));
  row("Deskripsi", transaction.description || "-");
  row("Kategori", category?.name ?? "Tanpa kategori");
  row(
    "Dompet",
    wallet
      ? `${wallet.name}${wallet.account_number_last4 ? ` ••••${wallet.account_number_last4}` : ""}`
      : "-",
  );
  row("Metode bayar", PAYMENT_METHOD_LABELS[transaction.payment_method] ?? transaction.payment_method);

  y += 4;
  doc.setDrawColor(...LINE);
  doc.line(margin, y, pageWidth - margin, y);
  y += 22;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  doc.text("Total", margin, y);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...INK);
  doc.text(formatRupiah(transaction.amount), pageWidth - margin, y + 2, { align: "right" });

  drawFooter(doc, [transaction], pageWidth, margin, contentWidth, y);
}

function buildMultiReceipt(
  doc: jsPDF,
  store: AppStore,
  transactions: Transaction[],
  pageWidth: number,
  margin: number,
  contentWidth: number,
): void {
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = drawHeader(doc, store, transactions, pageWidth, margin, 40, false);

  const drawTableHead = () => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text("No", margin, y);
    doc.text("Deskripsi", margin + 22, y);
    doc.text("Nominal", pageWidth - margin, y, { align: "right" });
    y += 8;
    doc.setDrawColor(...LINE);
    doc.line(margin, y, pageWidth - margin, y);
    y += 14;
  };

  drawTableHead();

  transactions.forEach((transaction, index) => {
    const category = store.categories.find((item) => item.id === transaction.category_id);
    const wallet = store.wallets.find((item) => item.id === transaction.wallet_id);
    const description = doc.splitTextToSize(transaction.description || "-", contentWidth - 110);
    const meta = `${formatDateID(transaction.occurred_at)} · ${category?.name ?? "Tanpa kategori"} · ${wallet?.name ?? "-"}`;
    const metaLines = doc.splitTextToSize(meta, contentWidth - 110);
    const rowHeight = Math.max(28, (description.length + metaLines.length) * 11 + 8);

    if (y + rowHeight > pageHeight - 70) {
      doc.addPage();
      y = drawHeader(doc, store, transactions, pageWidth, margin, 40, true);
      drawTableHead();
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(String(index + 1), margin, y);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...INK);
    doc.text(description, margin + 22, y);

    let metaY = y + description.length * 11;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(metaLines, margin + 22, metaY);
    metaY += metaLines.length * 11;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...INK);
    doc.text(formatRupiah(transaction.amount), pageWidth - margin, y, { align: "right" });

    y = Math.max(metaY + 4, y + 26);
    doc.setDrawColor(...LINE);
    doc.line(margin, y - 4, pageWidth - margin, y - 4);
  });

  const total = transactions.reduce((sum, transaction) => sum + transaction.amount, 0);
  if (y + 50 > pageHeight - 70) {
    doc.addPage();
    y = drawHeader(doc, store, transactions, pageWidth, margin, 40, true);
  }

  y += 10;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  doc.text(`Total (${transactions.length} transaksi)`, margin, y);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...INK);
  doc.text(formatRupiah(total), pageWidth - margin, y + 2, { align: "right" });

  drawFooter(doc, transactions, pageWidth, margin, contentWidth, y);
}

export function buildReceiptPdf(store: AppStore, input: ReceiptInput): ArrayBuffer {
  const transactions = normalizeTransactions(input);
  const doc = new jsPDF({ unit: "pt", format: "a5", orientation: "portrait" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 32;
  const contentWidth = pageWidth - margin * 2;

  if (transactions.length === 1) {
    buildSingleReceipt(doc, store, transactions[0], pageWidth, margin, contentWidth);
  } else {
    buildMultiReceipt(doc, store, transactions, pageWidth, margin, contentWidth);
  }

  return doc.output("arraybuffer");
}
