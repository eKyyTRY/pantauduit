import type { AppStore, PaymentMethod, TransactionType } from "../types";
import { datePart } from "../format";
import { PAYMENT_METHOD_LABELS } from "../validation";

const TYPE_LABELS: Record<TransactionType, string> = {
  income: "Pemasukan",
  expense: "Pengeluaran",
  transfer: "Transfer",
};

export function csvEscape(value: string | number): string {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildTransactionsCsv(store: AppStore, transactions: AppStore["transactions"]): string {
  const headers = [
    "tanggal",
    "jenis",
    "kategori",
    "dompet",
    "dompet_tujuan",
    "nominal",
    "metode_pembayaran",
    "deskripsi",
  ];
  const categoryName = (id: string | null) =>
    id ? store.categories.find((category) => category.id === id)?.name ?? "Tanpa kategori" : "-";
  const walletName = (id: string | null) =>
    id ? store.wallets.find((wallet) => wallet.id === id)?.name ?? "-" : "";

  const lines = [headers.join(",")];
  for (const tx of transactions) {
    lines.push(
      [
        datePart(tx.occurred_at),
        TYPE_LABELS[tx.type],
        tx.type === "transfer" ? "-" : categoryName(tx.category_id),
        walletName(tx.wallet_id),
        tx.type === "transfer" ? walletName(tx.to_wallet_id) : "",
        tx.amount,
        PAYMENT_METHOD_LABELS[tx.payment_method as PaymentMethod] ?? tx.payment_method,
        tx.description,
      ]
        .map((value) => csvEscape(value))
        .join(","),
    );
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
