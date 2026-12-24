import ExcelJS from "exceljs";
import type { AppStore } from "../types";
import type { ReportData } from "./data";
import { datePart, formatDateID, formatDateTimeID } from "../format";
import { ASSET_CATEGORY_LABELS, PAYMENT_METHOD_LABELS, WALLET_TYPE_LABELS } from "../validation";
import { LOGO_PNG_BASE64 } from "./logo-data";

type CellValue = ExcelJS.CellValue;

const C = {
  dark: "FF08110E",
  darkSoft: "FF101B17",
  darkLine: "FF1B2B24",
  mint: "FF34D9A3",
  emerald: "FF10B981",
  mintSoft: "FFE8FBF4",
  ink: "FF0F172A",
  muted: "FF64748B",
  line: "FFE2E8F0",
  soft: "FFF4F7F6",
  white: "FFFFFFFF",
  danger: "FFDC2626",
  greenText: "FF1C4838",
};

const MONEY_FMT = '"Rp"#,##0;[Red]-"Rp"#,##0';
const PCT_FMT = '0.0"%"';
const DATE_FMT = "dd mmm yyyy";

const thinLine: Partial<ExcelJS.Borders> = {
  bottom: { style: "thin", color: { argb: C.line } },
};

function toExcelDate(value: string): Date | string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function styleRange(
  sheet: ExcelJS.Worksheet,
  top: number,
  left: number,
  bottom: number,
  right: number,
  apply: (cell: ExcelJS.Cell, row: number, col: number) => void,
): void {
  for (let row = top; row <= bottom; row += 1) {
    for (let col = left; col <= right; col += 1) {
      apply(sheet.getCell(row, col), row, col);
    }
  }
}

function cardBorder(
  sheet: ExcelJS.Worksheet,
  top: number,
  left: number,
  bottom: number,
  right: number,
): void {
  const side = { style: "thin" as const, color: { argb: C.line } };
  styleRange(sheet, top, left, bottom, right, (cell, row, col) => {
    cell.border = {
      top: row === top ? side : cell.border?.top,
      bottom: row === bottom ? side : cell.border?.bottom,
      left: col === left ? side : cell.border?.left,
      right: col === right ? side : cell.border?.right,
    };
  });
}

interface DataSheetOptions {
  name: string;
  title: string;
  subtitle: string;
  headers: string[];
  rows: CellValue[][];
  widths: number[];
  moneyColumns?: number[];
  percentColumns?: number[];
  dateColumns?: number[];
  tabColor?: string;
  totalLabel?: string;
  totalColumns?: number[];
  totalValues?: Record<number, number>;
}

export async function buildReportXlsx(store: AppStore, data: ReportData): Promise<ArrayBuffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "PantauDuit";
  workbook.created = new Date();
  workbook.title = data.period.label;
  workbook.subject = "Laporan keuangan PantauDuit";
  workbook.company = "PantauDuit";

  const logoId = workbook.addImage({
    base64: `data:image/png;base64,${LOGO_PNG_BASE64}`,
    extension: "png",
  });

  const periodText = `${data.period.label} · ${formatDateID(data.period.start)} s.d. ${formatDateID(data.period.end)}`;
  const ownerText = `${data.user_name}${data.is_demo ? " (data contoh)" : ""}`;

  const addBanner = (
    sheet: ExcelJS.Worksheet,
    columnCount: number,
    subtitle: string,
    bannerHeight: number,
    subHeight: number,
    logoSize: number,
  ) => {
    sheet.mergeCells(1, 1, 1, columnCount);
    const titleCell = sheet.getCell(1, 1);
    titleCell.value = "PantauDuit";
    styleRange(sheet, 1, 1, 1, columnCount, (cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.dark } };
    });
    titleCell.font = { name: "Calibri", size: 17, bold: true, color: { argb: C.mint } };
    titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 5 };
    sheet.getRow(1).height = bannerHeight;

    sheet.mergeCells(2, 1, 2, columnCount);
    const subCell = sheet.getCell(2, 1);
    subCell.value = subtitle;
    styleRange(sheet, 2, 1, 2, columnCount, (cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.darkSoft } };
    });
    subCell.font = { name: "Calibri", size: 10, color: { argb: "FFB8CEC4" } };
    subCell.alignment = { vertical: "middle", horizontal: "left", indent: 6 };
    sheet.getRow(2).height = subHeight;

    sheet.addImage(logoId, {
      tl: { col: 0.18, row: 0.1 },
      ext: { width: logoSize, height: logoSize },
      editAs: "oneCell",
    });
  };

  const addDataSheet = (options: DataSheetOptions) => {
    const sheet = workbook.addWorksheet(options.name, {
      properties: { tabColor: { argb: options.tabColor ?? C.mint }, defaultRowHeight: 19 },
    });
    const columnCount = options.headers.length;
    const moneyColumns = new Set(options.moneyColumns ?? []);
    const percentColumns = new Set(options.percentColumns ?? []);
    const dateColumns = new Set(options.dateColumns ?? []);

    addBanner(sheet, columnCount, `${periodText} · ${options.title}`, 26, 20, 36);

    // Baris pemisah tipis.
    sheet.getRow(3).height = 6;

    const headerRow = sheet.getRow(4);
    options.headers.forEach((header, index) => {
      const cell = headerRow.getCell(index + 1);
      cell.value = header;
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.darkLine } };
      cell.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: C.mint } };
      cell.alignment = {
        vertical: "middle",
        horizontal: moneyColumns.has(index) || percentColumns.has(index) ? "right" : "left",
        indent: moneyColumns.has(index) || percentColumns.has(index) ? 0 : 1,
      };
      cell.border = { bottom: { style: "medium", color: { argb: C.mint } } };
    });
    headerRow.height = 22;

    if (options.rows.length === 0) {
      const rowNumber = 5;
      sheet.mergeCells(rowNumber, 1, rowNumber, columnCount);
      const cell = sheet.getCell(rowNumber, 1);
      cell.value = "Tidak ada data pada periode ini";
      styleRange(sheet, rowNumber, 1, rowNumber, columnCount, (target) => {
        target.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.soft } };
      });
      cell.font = { name: "Calibri", size: 10, italic: true, color: { argb: C.muted } };
      cell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
      sheet.getRow(rowNumber).height = 24;
    } else {
      options.rows.forEach((values, rowIndex) => {
        const rowNumber = 5 + rowIndex;
        const row = sheet.getRow(rowNumber);
        row.height = 19;
        values.forEach((value, colIndex) => {
          const cell = row.getCell(colIndex + 1);
          cell.value = value;
          const isMoney = moneyColumns.has(colIndex);
          const isPercent = percentColumns.has(colIndex);
          const isDate = dateColumns.has(colIndex);
          if (isDate && typeof value === "string") cell.value = toExcelDate(value);
          cell.font = { name: "Calibri", size: 9.5, color: { argb: C.ink } };
          cell.alignment = {
            vertical: "middle",
            horizontal: isMoney || isPercent ? "right" : isDate ? "center" : "left",
            indent: isMoney || isPercent || isDate ? 0 : 1,
          };
          cell.border = thinLine;
          if (isMoney) cell.numFmt = MONEY_FMT;
          if (isPercent) cell.numFmt = PCT_FMT;
          if (isDate) cell.numFmt = DATE_FMT;
          if (rowIndex % 2 === 1) {
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.soft } };
          }
          if (typeof value === "number" && value < 0 && isMoney) {
            cell.font = { name: "Calibri", size: 9.5, color: { argb: C.danger } };
          }
        });
      });

      const lastDataRow = 4 + options.rows.length;
      sheet.autoFilter = {
        from: { row: 4, column: 1 },
        to: { row: lastDataRow, column: columnCount },
      };

      if (options.totalColumns && options.totalColumns.length > 0) {
        const totalRowNumber = lastDataRow + 1;
        const totalRow = sheet.getRow(totalRowNumber);
        totalRow.height = 22;
        for (let col = 1; col <= columnCount; col += 1) {
          const cell = totalRow.getCell(col);
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.mintSoft } };
          cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: C.greenText } };
          cell.border = { top: { style: "medium", color: { argb: C.mint } } };
          cell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
        }
        totalRow.getCell(1).value = options.totalLabel ?? "Total";
        for (const columnIndex of options.totalColumns) {
          const colLetter = sheet.getColumn(columnIndex).letter;
          const cell = totalRow.getCell(columnIndex);
          cell.value = {
            formula: `SUM(${colLetter}5:${colLetter}${lastDataRow})`,
            result: options.totalValues?.[columnIndex] ?? 0,
          } as ExcelJS.CellFormulaValue;
          cell.numFmt = MONEY_FMT;
          cell.alignment = { vertical: "middle", horizontal: "right" };
        }
      }
    }

    options.widths.forEach((width, index) => {
      sheet.getColumn(index + 1).width = width;
    });
    sheet.views = [{ state: "frozen", ySplit: 4, showGridLines: false }];
    sheet.pageSetup = {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 },
    };
    sheet.headerFooter = {
      oddFooter: "&L&8PantauDuit · Laporan Keuangan&R&8Halaman &P dari &N",
    };
    return sheet;
  };

  // ---------------------------------------------------------------------------
  // Ringkasan
  // ---------------------------------------------------------------------------
  const summarySheet = workbook.addWorksheet("Ringkasan", {
    properties: { tabColor: { argb: C.mint }, defaultRowHeight: 19 },
  });
  addBanner(summarySheet, 4, periodText, 34, 22, 44);

  summarySheet.mergeCells(3, 1, 3, 4);
  const metaCell = summarySheet.getCell(3, 1);
  metaCell.value = `Pemilik: ${ownerText}   ·   Dibuat: ${formatDateTimeID(data.generated_at)}   ·   Zona waktu: ${data.timezone}`;
  styleRange(summarySheet, 3, 1, 3, 4, (cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.mintSoft } };
  });
  metaCell.font = { name: "Calibri", size: 9, color: { argb: C.greenText } };
  metaCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  summarySheet.getRow(3).height = 21;
  summarySheet.getRow(4).height = 8;

  const s = data.summary;
  const drawCard = (
    topRow: number,
    leftCol: number,
    label: string,
    value: CellValue,
    numFmt: string | null,
    colorArgb: string,
  ) => {
    const rightCol = leftCol + 1;
    const bottomRow = topRow + 1;
    summarySheet.mergeCells(topRow, leftCol, topRow, rightCol);
    summarySheet.mergeCells(bottomRow, leftCol, bottomRow, rightCol);
    const labelCell = summarySheet.getCell(topRow, leftCol);
    labelCell.value = label;
    styleRange(summarySheet, topRow, leftCol, topRow, rightCol, (cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.soft } };
    });
    labelCell.font = { name: "Calibri", size: 9, color: { argb: C.muted } };
    labelCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

    const valueCell = summarySheet.getCell(bottomRow, leftCol);
    valueCell.value = value;
    styleRange(summarySheet, bottomRow, leftCol, bottomRow, rightCol, (cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.white } };
    });
    valueCell.font = { name: "Calibri", size: 14, bold: true, color: { argb: colorArgb } };
    valueCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    if (numFmt) valueCell.numFmt = numFmt;
    cardBorder(summarySheet, topRow, leftCol, bottomRow, rightCol);
    summarySheet.getRow(topRow).height = 20;
    summarySheet.getRow(bottomRow).height = 28;
  };

  const blankRow = (rowNumber: number) => {
    summarySheet.getRow(rowNumber).height = 8;
  };

  drawCard(5, 1, "Total pemasukan", s.income, MONEY_FMT, C.emerald);
  drawCard(5, 3, "Total pengeluaran", s.expense, MONEY_FMT, C.danger);
  blankRow(7);
  drawCard(8, 1, "Arus kas bersih", s.net, MONEY_FMT, s.net >= 0 ? C.ink : C.danger);
  drawCard(8, 3, "Saving rate", s.saving_rate === null ? "N/A" : s.saving_rate, s.saving_rate === null ? null : PCT_FMT, C.ink);
  blankRow(10);
  drawCard(11, 1, "Kekayaan bersih", s.net_worth, MONEY_FMT, C.ink);
  drawCard(11, 3, "Total saldo dompet", s.wallets_total, MONEY_FMT, C.ink);
  blankRow(13);
  drawCard(14, 1, "Nilai aset non-kas", s.assets_total, MONEY_FMT, C.ink);
  drawCard(14, 3, "Nilai pasar portofolio", s.portfolio_market_value, MONEY_FMT, C.ink);

  summarySheet.mergeCells(17, 1, 17, 4);
  const sectionCell = summarySheet.getCell(17, 1);
  sectionCell.value = "Perbandingan & Aktivitas";
  styleRange(summarySheet, 17, 1, 17, 4, (cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.darkLine } };
  });
  sectionCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: C.mint } };
  sectionCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  summarySheet.getRow(17).height = 22;

  const comparisonRows: Array<[string, CellValue, string | null]> = [
    ["Periode pembanding", data.period.comparisonLabel, null],
    ["Pemasukan periode pembanding", s.previous_income, MONEY_FMT],
    ["Perubahan pemasukan", s.income_delta_pct === null ? "N/A" : s.income_delta_pct, s.income_delta_pct === null ? null : PCT_FMT],
    ["Perubahan pengeluaran", s.expense_delta_pct === null ? "N/A" : s.expense_delta_pct, s.expense_delta_pct === null ? null : PCT_FMT],
    ["Jumlah transaksi", s.transaction_count, null],
    ["Jumlah transfer", s.transfer_count, null],
  ];
  comparisonRows.forEach(([label, value, numFmt], index) => {
    const rowNumber = 18 + index;
    summarySheet.mergeCells(rowNumber, 2, rowNumber, 4);
    const labelCell = summarySheet.getCell(rowNumber, 1);
    labelCell.value = label;
    labelCell.font = { name: "Calibri", size: 9.5, color: { argb: C.ink } };
    labelCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    labelCell.border = thinLine;
    const valueCell = summarySheet.getCell(rowNumber, 2);
    valueCell.value = value;
    valueCell.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: C.ink } };
    valueCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    if (numFmt) valueCell.numFmt = numFmt;
    styleRange(summarySheet, rowNumber, 1, rowNumber, 4, (cell) => {
      cell.border = thinLine;
      if (index % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.soft } };
      }
    });
    summarySheet.getRow(rowNumber).height = 20;
  });

  summarySheet.mergeCells(25, 1, 25, 4);
  const noteCell = summarySheet.getCell(25, 1);
  noteCell.value =
    "Transfer tidak dihitung sebagai pemasukan atau pengeluaran. Kekayaan bersih = saldo dompet + aset non-kas + nilai pasar portofolio.";
  noteCell.font = { name: "Calibri", size: 8.5, italic: true, color: { argb: C.muted } };
  noteCell.alignment = { vertical: "middle", horizontal: "left", indent: 1, wrapText: true };
  summarySheet.getRow(25).height = 26;

  [24, 22, 24, 22].forEach((width, index) => {
    summarySheet.getColumn(index + 1).width = width;
  });
  summarySheet.views = [{ showGridLines: false }];
  summarySheet.pageSetup = {
    orientation: "portrait",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.5, right: 0.5, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 },
  };
  summarySheet.headerFooter = {
    oddFooter: "&L&8PantauDuit · Laporan Keuangan&R&8Halaman &P dari &N",
  };

  // ---------------------------------------------------------------------------
  // Sheet transaksi & modul
  // ---------------------------------------------------------------------------
  const categoryName = (id: string | null) =>
    id ? store.categories.find((category) => category.id === id)?.name ?? "Tanpa kategori" : "-";
  const walletName = (id: string | null) =>
    id ? store.wallets.find((wallet) => wallet.id === id)?.name ?? "-" : "-";

  const incomeTxs = data.transactions.filter((tx) => tx.type === "income");
  addDataSheet({
    name: "Pemasukan",
    title: "Pemasukan",
    subtitle: periodText,
    headers: ["Tanggal", "Kategori", "Dompet", "Metode Pembayaran", "Deskripsi", "Nominal"],
    rows: incomeTxs.map((tx) => [
      datePart(tx.occurred_at),
      categoryName(tx.category_id),
      walletName(tx.wallet_id),
      PAYMENT_METHOD_LABELS[tx.payment_method] ?? tx.payment_method,
      tx.description.trim() || "-",
      tx.amount,
    ]),
    widths: [13, 24, 17, 19, 36, 18],
    moneyColumns: [5],
    dateColumns: [0],
    tabColor: C.emerald,
    totalLabel: "Total Pemasukan",
    totalColumns: [6],
    totalValues: { 6: s.income },
  });

  const expenseTxs = data.transactions.filter((tx) => tx.type === "expense");
  addDataSheet({
    name: "Pengeluaran",
    title: "Pengeluaran",
    subtitle: periodText,
    headers: ["Tanggal", "Kategori", "Dompet", "Metode Pembayaran", "Deskripsi", "Nominal"],
    rows: expenseTxs.map((tx) => [
      datePart(tx.occurred_at),
      categoryName(tx.category_id),
      walletName(tx.wallet_id),
      PAYMENT_METHOD_LABELS[tx.payment_method] ?? tx.payment_method,
      tx.description.trim() || "-",
      tx.amount,
    ]),
    widths: [13, 24, 17, 19, 36, 18],
    moneyColumns: [5],
    dateColumns: [0],
    tabColor: C.danger,
    totalLabel: "Total Pengeluaran",
    totalColumns: [6],
    totalValues: { 6: s.expense },
  });

  const transferTxs = data.transactions.filter((tx) => tx.type === "transfer");
  addDataSheet({
    name: "Transfer",
    title: "Transfer",
    subtitle: periodText,
    headers: ["Tanggal", "Dompet Asal", "Dompet Tujuan", "Deskripsi", "Nominal"],
    rows: transferTxs.map((tx) => [
      datePart(tx.occurred_at),
      walletName(tx.wallet_id),
      walletName(tx.to_wallet_id),
      tx.description.trim() || "-",
      tx.amount,
    ]),
    widths: [13, 19, 19, 36, 18],
    moneyColumns: [4],
    dateColumns: [0],
    tabColor: "FF3B82F6",
    totalLabel: "Total Transfer",
    totalColumns: [5],
    totalValues: { 5: transferTxs.reduce((sum, tx) => sum + tx.amount, 0) },
  });

  addDataSheet({
    name: "Dompet",
    title: "Dompet",
    subtitle: periodText,
    headers: ["Dompet", "Jenis", "Saldo", "Default"],
    rows: data.wallets.map((wallet) => [
      wallet.name,
      WALLET_TYPE_LABELS[wallet.type_label as keyof typeof WALLET_TYPE_LABELS] ?? wallet.type_label,
      wallet.balance,
      wallet.is_default ? "Ya" : "Tidak",
    ]),
    widths: [24, 22, 20, 12],
    moneyColumns: [2],
    tabColor: C.mint,
    totalLabel: "Total Saldo",
    totalColumns: [3],
    totalValues: { 3: s.wallets_total },
  });

  addDataSheet({
    name: "Aset",
    title: "Aset Non-Kas",
    subtitle: periodText,
    headers: ["Nama", "Kategori", "Tanggal Perolehan", "Harga Perolehan", "Nilai Saat Ini", "Perubahan Nilai"],
    rows: data.assets.map((asset) => [
      asset.name,
      ASSET_CATEGORY_LABELS[asset.category as keyof typeof ASSET_CATEGORY_LABELS] ?? asset.category,
      asset.purchase_date,
      asset.purchase_price,
      asset.current_value,
      asset.gain,
    ]),
    widths: [28, 17, 17, 20, 20, 20],
    moneyColumns: [3, 4, 5],
    dateColumns: [2],
    tabColor: "FFD97706",
    totalLabel: "Total Aset",
    totalColumns: [4, 5, 6],
    totalValues: {
      4: data.assets.reduce((sum, asset) => sum + asset.purchase_price, 0),
      5: data.assets.reduce((sum, asset) => sum + (asset.current_value ?? 0), 0),
      6: data.assets.reduce((sum, asset) => sum + (asset.gain ?? 0), 0),
    },
  });

  addDataSheet({
    name: "Portofolio",
    title: "Portofolio Saham",
    subtitle: periodText,
    headers: ["Simbol", "Nama", "Lots", "Avg Cost", "Harga Terakhir", "Nilai Pasar", "Unrealized P/L", "Unrealized P/L %", "Dividen"],
    rows: data.portfolio.holdings.map((holding) => [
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
    widths: [11, 32, 9, 16, 16, 18, 18, 17, 16],
    moneyColumns: [3, 4, 5, 6, 8],
    percentColumns: [7],
    tabColor: "FF65A30D",
    totalLabel: "Total Portofolio",
    totalColumns: [6, 7, 9],
    totalValues: {
      6: data.portfolio.holdings.reduce((sum, holding) => sum + (holding.market_value ?? 0), 0),
      7: data.portfolio.holdings.reduce((sum, holding) => sum + (holding.unrealized_pl ?? 0), 0),
      9: data.portfolio.holdings.reduce((sum, holding) => sum + holding.dividends_total, 0),
    },
  });

  addDataSheet({
    name: "Goals",
    title: "Target Tabungan",
    subtitle: periodText,
    headers: ["Target", "Terkumpul", "Target Nominal", "Progress %", "Tenggat", "Status"],
    rows: data.goals.map((goal) => [
      goal.name,
      goal.saved,
      goal.target_amount,
      goal.progress_pct,
      goal.deadline,
      goal.status_label,
    ]),
    widths: [26, 18, 18, 14, 16, 18],
    moneyColumns: [1, 2],
    percentColumns: [3],
    dateColumns: [4],
    tabColor: C.mint,
    totalLabel: "Total Target",
    totalColumns: [2, 3],
    totalValues: {
      2: data.goals.reduce((sum, goal) => sum + goal.saved, 0),
      3: data.goals.reduce((sum, goal) => sum + goal.target_amount, 0),
    },
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return buffer as ArrayBuffer;
}
