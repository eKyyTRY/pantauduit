import ExcelJS from "exceljs";
import type { AppStore } from "../types";
import type { ReportData } from "./data";
import { datePart, formatDateID } from "../format";
import { ASSET_CATEGORY_LABELS, PAYMENT_METHOD_LABELS, WALLET_TYPE_LABELS } from "../validation";

type CellValue = string | number | null;

const NAVY = "FF111C2E";
const INK = "FF0F172A";
const HEADER_INK = "FFF8FAFC";

function styleSheet(sheet: ExcelJS.Worksheet, widths: number[], moneyColumns: number[]): void {
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.getRow(1).font = { bold: true, color: { argb: HEADER_INK } };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
  sheet.getRow(1).alignment = { vertical: "middle" };
  sheet.columns.forEach((column, index) => {
    column.width = widths[index] ?? 16;
  });
  for (const colIndex of moneyColumns) {
    sheet.getColumn(colIndex + 1).numFmt = "#,##0";
  }
}

function addSheet(
  workbook: ExcelJS.Workbook,
  name: string,
  headers: string[],
  rows: CellValue[][],
  widths: number[],
  moneyColumns: number[] = [],
): void {
  const sheet = workbook.addWorksheet(name);
  sheet.addRow(headers);
  if (rows.length === 0) {
    sheet.addRow(["Tidak ada data pada periode ini"]);
  } else {
    for (const row of rows) sheet.addRow(row);
  }
  styleSheet(sheet, widths, moneyColumns);
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    row.font = { color: { argb: INK }, size: 10 };
  });
}

export async function buildReportXlsx(store: AppStore, data: ReportData): Promise<ArrayBuffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "PantauDuit";
  workbook.created = new Date();
  workbook.title = data.period.label;

  const categoryName = (id: string | null) =>
    id ? store.categories.find((category) => category.id === id)?.name ?? "Tanpa kategori" : "-";
  const walletName = (id: string | null) =>
    id ? store.wallets.find((wallet) => wallet.id === id)?.name ?? "-" : "-";

  const s = data.summary;
  addSheet(
    workbook,
    "Ringkasan",
    ["Metrik", "Nilai"],
    [
      ["Laporan", data.period.label],
      ["Pemilik", `${data.user_name}${data.is_demo ? " (data contoh)" : ""}`],
      ["Periode", `${formatDateID(data.period.start)} s.d. ${formatDateID(data.period.end)}`],
      ["Zona waktu", data.timezone],
      ["Dibuat", formatDateID(data.generated_at)],
      ["Total pemasukan", s.income],
      ["Total pengeluaran", s.expense],
      ["Arus kas bersih", s.net],
      ["Saving rate (%)", s.saving_rate === null ? "N/A" : s.saving_rate],
      ["Jumlah transaksi", s.transaction_count],
      ["Jumlah transfer", s.transfer_count],
      ["Total saldo dompet", s.wallets_total],
      ["Nilai aset non-kas", s.assets_total],
      ["Nilai pasar portofolio", s.portfolio_market_value],
      ["Kekayaan bersih", s.net_worth],
      ["Pembanding", data.period.comparisonLabel],
      ["Perubahan pemasukan (%)", s.income_delta_pct === null ? "N/A" : s.income_delta_pct],
      ["Perubahan pengeluaran (%)", s.expense_delta_pct === null ? "N/A" : s.expense_delta_pct],
    ],
    [34, 26],
    [1],
  );

  const incomeRows = data.transactions
    .filter((tx) => tx.type === "income")
    .map((tx) => [
      datePart(tx.occurred_at),
      categoryName(tx.category_id),
      walletName(tx.wallet_id),
      PAYMENT_METHOD_LABELS[tx.payment_method] ?? tx.payment_method,
      tx.description,
      tx.amount,
    ]);
  addSheet(
    workbook,
    "Pemasukan",
    ["Tanggal", "Kategori", "Dompet", "Metode Pembayaran", "Deskripsi", "Nominal"],
    incomeRows,
    [12, 24, 16, 18, 34, 16],
    [5],
  );

  const expenseRows = data.transactions
    .filter((tx) => tx.type === "expense")
    .map((tx) => [
      datePart(tx.occurred_at),
      categoryName(tx.category_id),
      walletName(tx.wallet_id),
      PAYMENT_METHOD_LABELS[tx.payment_method] ?? tx.payment_method,
      tx.description,
      tx.amount,
    ]);
  addSheet(
    workbook,
    "Pengeluaran",
    ["Tanggal", "Kategori", "Dompet", "Metode Pembayaran", "Deskripsi", "Nominal"],
    expenseRows,
    [12, 24, 16, 18, 34, 16],
    [5],
  );

  const transferRows = data.transactions
    .filter((tx) => tx.type === "transfer")
    .map((tx) => [
      datePart(tx.occurred_at),
      walletName(tx.wallet_id),
      walletName(tx.to_wallet_id),
      tx.description,
      tx.amount,
    ]);
  addSheet(
    workbook,
    "Transfer",
    ["Tanggal", "Dompet Asal", "Dompet Tujuan", "Deskripsi", "Nominal"],
    transferRows,
    [12, 18, 18, 34, 16],
    [4],
  );

  addSheet(
    workbook,
    "Dompet",
    ["Dompet", "Jenis", "Saldo", "Default"],
    data.wallets.map((wallet) => [wallet.name, WALLET_TYPE_LABELS[wallet.type_label as keyof typeof WALLET_TYPE_LABELS] ?? wallet.type_label, wallet.balance, wallet.is_default ? "Ya" : "Tidak"]),
    [22, 20, 18, 10],
    [2],
  );

  addSheet(
    workbook,
    "Aset",
    ["Nama", "Kategori", "Tanggal Perolehan", "Harga Perolehan", "Nilai Saat Ini", "Perubahan Nilai"],
    data.assets.map((asset) => [
      asset.name,
      ASSET_CATEGORY_LABELS[asset.category as keyof typeof ASSET_CATEGORY_LABELS] ?? asset.category,
      asset.purchase_date,
      asset.purchase_price,
      asset.current_value,
      asset.gain,
    ]),
    [28, 16, 16, 18, 18, 18],
    [3, 4, 5],
  );

  addSheet(
    workbook,
    "Portofolio",
    ["Simbol", "Nama", "Lots", "Avg Cost", "Harga Terakhir", "Nilai Pasar", "Unrealized P/L", "Unrealized P/L %", "Dividen"],
    data.portfolio.holdings.map((holding) => [
      holding.symbol,
      holding.name,
      holding.lots,
      holding.avg_cost_per_share,
      holding.last_price,
      holding.market_value,
      holding.unrealized_pl,
      holding.unrealized_pl_pct,
      holding.dividends_total,
    ]),
    [10, 32, 8, 14, 14, 16, 16, 16, 14],
    [3, 4, 5, 6, 8],
  );

  addSheet(
    workbook,
    "Goals",
    ["Target", "Terkumpul", "Target Nominal", "Progress %", "Tenggat", "Status"],
    data.goals.map((goal) => [
      goal.name,
      goal.saved,
      goal.target_amount,
      goal.progress_pct,
      goal.deadline,
      goal.status_label,
    ]),
    [24, 16, 16, 12, 14, 16],
    [1, 2],
  );

  const buffer = await workbook.xlsx.writeBuffer();
  return buffer as ArrayBuffer;
}
