import { jsPDF } from "jspdf";
import type { AppStore, Transaction } from "./types";
import {
  datePart,
  formatDateTimeID,
  formatRupiah,
} from "./format";
import { PAYMENT_METHOD_LABELS } from "./validation";

const INK: [number, number, number] = [15, 23, 42];
const MUTED: [number, number, number] = [100, 116, 139];
const EMERALD: [number, number, number] = [16, 185, 129];
const MINT: [number, number, number] = [52, 217, 163];
const DARK: [number, number, number] = [8, 17, 14];
const LINE: [number, number, number] = [226, 232, 240];
const SOFT: [number, number, number] = [244, 247, 246];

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

function drawBrandHeader(
  doc: jsPDF,
  store: AppStore,
  transactions: Transaction[],
  pageWidth: number,
  margin: number,
  continued: boolean,
): number {
  const contentWidth = pageWidth - margin * 2;
  doc.setFillColor(...DARK);
  doc.roundedRect(margin, 26, contentWidth, 78, 10, 10, "F");

  // Aksen mint di sisi kiri header.
  doc.setFillColor(...MINT);
  doc.roundedRect(margin + 14, 42, 4, 46, 2, 2, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...MINT);
  doc.text("PantauDuit", margin + 28, 56);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(190, 205, 198);
  doc.text(
    continued ? "STRUK PENGELUARAN · LANJUTAN" : "STRUK PENGELUARAN",
    margin + 28,
    70,
  );
  doc.text(`No. ${receiptNumber(transactions)}`, margin + 28, 84);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(190, 205, 198);
  doc.text("Dicetak", pageWidth - margin - 16, 56, { align: "right" });
  doc.setTextColor(...MINT);
  doc.setFont("helvetica", "bold");
  doc.text(formatDateTimeID(new Date().toISOString()), pageWidth - margin - 16, 70, {
    align: "right",
  });

  const payerName = store.profile.full_name || "Pengguna PantauDuit";
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(190, 205, 198);
  doc.text(`Pembayar: ${payerName}`, pageWidth - margin - 16, 84, { align: "right" });

  return 126;
}

function drawFooter(
  doc: jsPDF,
  transactions: Transaction[],
  pageWidth: number,
  margin: number,
  contentWidth: number,
) {
  const pageHeight = doc.internal.pageSize.getHeight();
  const y = pageHeight - 62;
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageWidth - margin, y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  const notes = doc.splitTextToSize(
    "Dokumen ini dibuat manual oleh pengguna PantauDuit sebagai bukti pencatatan internal dan bukan bukti pembayaran resmi dari merchant.",
    contentWidth,
  );
  doc.text(notes, margin, y + 12);

  doc.setFontSize(7.5);
  doc.text("Dibuat oleh PantauDuit", margin, pageHeight - 28);
  doc.text(receiptNumber(transactions), pageWidth - margin, pageHeight - 28, { align: "right" });
}

function drawDetailRow(
  doc: jsPDF,
  label: string,
  value: string,
  margin: number,
  pageWidth: number,
  contentWidth: number,
  y: number,
): number {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text(label, margin + 14, y);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...INK);
  const lines = doc.splitTextToSize(value, contentWidth - 120);
  doc.text(lines, pageWidth - margin - 14, y, { align: "right" });
  return y + Math.max(16, lines.length * 12 + 4);
}

function buildSingleReceipt(
  doc: jsPDF,
  store: AppStore,
  transaction: Transaction,
  pageWidth: number,
  margin: number,
  contentWidth: number,
): void {
  let y = drawBrandHeader(doc, store, [transaction], pageWidth, margin, false);

  const wallet = store.wallets.find((item) => item.id === transaction.wallet_id);
  const category = store.categories.find((item) => item.id === transaction.category_id);

  // Kartu detail transaksi.
  const detailRows = [
    { label: "Tanggal & jam", value: formatDateTimeID(transaction.occurred_at) },
    { label: "Kategori", value: category?.name ?? "Tanpa kategori" },
    { label: "Dompet", value: wallet ? wallet.name : "-" },
    {
      label: "Metode bayar",
      value: PAYMENT_METHOD_LABELS[transaction.payment_method] ?? transaction.payment_method,
    },
    { label: "Deskripsi", value: transaction.description.trim() || "-" },
  ];

  let detailHeight = 24;
  for (const row of detailRows) {
    const lines = doc.splitTextToSize(row.value, contentWidth - 120);
    detailHeight += Math.max(16, lines.length * 12 + 4);
  }
  detailHeight += 4;

  doc.setFillColor(...SOFT);
  doc.roundedRect(margin, y, contentWidth, detailHeight, 8, 8, "F");

  y += 20;
  detailRows.forEach((row, index) => {
    y = drawDetailRow(doc, row.label, row.value, margin, pageWidth, contentWidth, y);
    if (index < detailRows.length - 1) {
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.5);
      doc.line(margin + 14, y - 8, pageWidth - margin - 14, y - 8);
    }
  });

  y += 14;

  // Panel total.
  const totalBoxHeight = 58;
  doc.setFillColor(230, 249, 242);
  doc.roundedRect(margin, y, contentWidth, totalBoxHeight, 10, 10, "F");
  doc.setFillColor(...EMERALD);
  doc.roundedRect(margin, y, 5, totalBoxHeight, 2.5, 2.5, "F");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text("Total pengeluaran", margin + 18, y + 22);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(...INK);
  doc.text(formatRupiah(transaction.amount), pageWidth - margin - 16, y + 38, { align: "right" });

  y += totalBoxHeight + 12;

  if (store.is_demo) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text("Data contoh - bukan transaksi nyata", margin, y);
  }

  drawFooter(doc, [transaction], pageWidth, margin, contentWidth);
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
  let y = drawBrandHeader(doc, store, transactions, pageWidth, margin, false);

  const colNo = margin + 12;
  const colDate = margin + 30;
  const colDesc = margin + 112;
  const colAmount = pageWidth - margin - 12;
  const descWidth = colAmount - colDesc - 78;

  const drawTableHead = () => {
    doc.setFillColor(...DARK);
    doc.roundedRect(margin, y, contentWidth, 22, 6, 6, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...MINT);
    doc.text("NO", colNo, y + 14);
    doc.text("TANGGAL", colDate, y + 14);
    doc.text("DESKRIPSI", colDesc, y + 14);
    doc.text("NOMINAL", colAmount, y + 14, { align: "right" });
    y += 34;
  };

  drawTableHead();

  transactions.forEach((transaction, index) => {
    const category = store.categories.find((item) => item.id === transaction.category_id);
    const wallet = store.wallets.find((item) => item.id === transaction.wallet_id);
    const title = transaction.description.trim() || category?.name || "Tanpa deskripsi";
    const meta = `${category?.name ?? "Tanpa kategori"} · ${wallet?.name ?? "-"}`;
    const descriptionLines = doc.splitTextToSize(title, descWidth);
    const metaLines = doc.splitTextToSize(meta, descWidth);
    const dateLines = doc.splitTextToSize(formatDateTimeID(transaction.occurred_at), 76);
    const rowHeight = Math.max(
      34,
      (descriptionLines.length + metaLines.length) * 11 + 16,
      dateLines.length * 10 + 16,
    );

    if (y + rowHeight > pageHeight - 96) {
      drawFooter(doc, transactions, pageWidth, margin, contentWidth);
      doc.addPage();
      y = drawBrandHeader(doc, store, transactions, pageWidth, margin, true);
      drawTableHead();
    }

    if (index % 2 === 1) {
      doc.setFillColor(...SOFT);
      doc.roundedRect(margin, y - 10, contentWidth, rowHeight, 6, 6, "F");
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(String(index + 1).padStart(2, "0"), colNo, y + 2);

    doc.setFontSize(7.5);
    doc.text(dateLines, colDate, y + 2);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...INK);
    doc.text(descriptionLines, colDesc, y + 2);

    let metaY = y + 2 + descriptionLines.length * 11;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(metaLines, colDesc, metaY);
    metaY += metaLines.length * 10;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...INK);
    doc.text(formatRupiah(transaction.amount), colAmount, y + 2, { align: "right" });

    y = Math.max(metaY + 8, y + rowHeight - 2);
  });

  const total = transactions.reduce((sum, transaction) => sum + transaction.amount, 0);
  if (y + 74 > pageHeight - 96) {
    drawFooter(doc, transactions, pageWidth, margin, contentWidth);
    doc.addPage();
    y = drawBrandHeader(doc, store, transactions, pageWidth, margin, true);
  }

  y += 10;
  doc.setFillColor(230, 249, 242);
  doc.roundedRect(margin, y, contentWidth, 56, 10, 10, "F");
  doc.setFillColor(...EMERALD);
  doc.roundedRect(margin, y, 5, 56, 2.5, 2.5, "F");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(`Total (${transactions.length} transaksi)`, margin + 18, y + 24);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...INK);
  doc.text(formatRupiah(total), pageWidth - margin - 16, y + 38, { align: "right" });

  if (store.is_demo) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text("Data contoh - bukan transaksi nyata", margin, y + 72);
  }

  drawFooter(doc, transactions, pageWidth, margin, contentWidth);
}

export function buildReceiptPdf(store: AppStore, input: ReceiptInput): ArrayBuffer {
  const transactions = normalizeTransactions(input);
  const doc = new jsPDF({ unit: "pt", format: "a5", orientation: "portrait" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 26;
  const contentWidth = pageWidth - margin * 2;

  if (transactions.length === 1) {
    buildSingleReceipt(doc, store, transactions[0], pageWidth, margin, contentWidth);
  } else {
    buildMultiReceipt(doc, store, transactions, pageWidth, margin, contentWidth);
  }

  return doc.output("arraybuffer");
}
