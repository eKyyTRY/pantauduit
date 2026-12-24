import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { ReportData } from "./data";
import { formatDateID, formatDateTimeID, formatPercent, formatRupiah } from "../format";
import { drawLogoMark } from "./brand";

type RGB = [number, number, number];
type Align = "left" | "right" | "center";

const DARK: RGB = [8, 17, 14];
const MINT: RGB = [52, 217, 163];
const EMERALD: RGB = [16, 185, 129];
const MINT_SOFT: RGB = [232, 251, 244];
const INK: RGB = [15, 23, 42];
const MUTED: RGB = [100, 116, 139];
const LINE: RGB = [226, 232, 240];
const SOFT: RGB = [244, 247, 246];
const DANGER: RGB = [220, 38, 38];
const BLUE: RGB = [59, 130, 246];
const AMBER: RGB = [217, 119, 6];
const LIME: RGB = [101, 163, 13];

interface KpiCard {
  label: string;
  value: string;
  accent: RGB;
  color: RGB;
}

export function buildReportPdf(data: ReportData): ArrayBuffer {
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;

  const drawHeroHeader = () => {
    const top = 24;
    const height = 106;
    doc.setFillColor(...DARK);
    doc.roundedRect(margin, top, contentWidth, height, 12, 12, "F");

    // Aksen mint halus di sudut kanan atas.
    doc.setFillColor(...EMERALD);
    doc.roundedRect(margin + contentWidth - 76, top + 14, 60, 3, 1.5, 1.5, "F");

    drawLogoMark(doc, margin + 16, top + 18, 40);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.setTextColor(...MINT);
    doc.text("PantauDuit", margin + 66, top + 40);

    doc.setFontSize(11.5);
    doc.setTextColor(236, 246, 241);
    doc.text(data.period.label, margin + 66, top + 57);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(168, 194, 183);
    doc.text(`Pemilik: ${data.user_name}${data.is_demo ? " (data contoh)" : ""}`, margin + 66, top + 73);
    doc.text(
      `Periode: ${formatDateID(data.period.start)} s.d. ${formatDateID(data.period.end)} (Asia/Jakarta)`,
      margin + 66,
      top + 87,
    );

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(140, 178, 163);
    doc.text("DIBUAT", margin + contentWidth - 16, top + 32, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...MINT);
    doc.text(formatDateTimeID(data.generated_at), margin + contentWidth - 16, top + 45, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(168, 194, 183);
    doc.text(
      data.is_demo ? "Mode data contoh" : "Laporan keuangan pribadi",
      margin + contentWidth - 16,
      top + 58,
      { align: "right" },
    );
  };

  const drawContinuationHeader = () => {
    doc.setFillColor(...DARK);
    doc.roundedRect(margin, 22, contentWidth, 30, 8, 8, "F");
    drawLogoMark(doc, margin + 8, 27, 20);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...MINT);
    doc.text("PantauDuit", margin + 34, 37);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(200, 220, 212);
    doc.text(data.period.label, margin + 34, 46);
    doc.text(
      `Pemilik: ${data.user_name}${data.is_demo ? " (data contoh)" : ""}`,
      pageWidth - margin - 12,
      41,
      { align: "right" },
    );
  };

  drawHeroHeader();
  let y = 24 + 106 + 20;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 64) {
      doc.addPage();
      drawContinuationHeader();
      y = 68;
    }
  };

  const drawSectionTitle = (title: string) => {
    doc.setFillColor(...MINT);
    doc.roundedRect(margin, y - 8.5, 3, 11, 1.5, 1.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...INK);
    doc.text(title, margin + 9, y);
    const lineStart = margin + 9 + doc.getTextWidth(title) + 10;
    if (lineStart < margin + contentWidth) {
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.6);
      doc.line(lineStart, y - 3.5, margin + contentWidth, y - 3.5);
    }
    y += 13;
  };

  const drawKpiCard = (x: number, top: number, width: number, height: number, card: KpiCard) => {
    doc.setFillColor(...SOFT);
    doc.roundedRect(x, top, width, height, 8, 8, "F");
    doc.setFillColor(...card.accent);
    doc.roundedRect(x, top, width, 3.5, 1.75, 1.75, "F");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(card.label, x + 10, top + 17);

    doc.setFont("helvetica", "bold");
    const valueSize = card.value.length > 16 ? 8.4 : card.value.length > 13 ? 9.4 : 11.2;
    doc.setFontSize(valueSize);
    doc.setTextColor(...card.color);
    doc.text(card.value, x + 10, top + 36, { maxWidth: width - 20 });
  };

  const s = data.summary;
  const gap = 8;
  const cardW = (contentWidth - gap * 3) / 4;
  const cardH = 50;
  const rowOne: KpiCard[] = [
    { label: "Total pemasukan", value: formatRupiah(s.income), accent: EMERALD, color: EMERALD },
    { label: "Total pengeluaran", value: formatRupiah(s.expense), accent: DANGER, color: DANGER },
    {
      label: "Arus kas bersih",
      value: formatRupiah(s.net, { signed: true }),
      accent: MINT,
      color: s.net >= 0 ? INK : DANGER,
    },
    {
      label: "Saving rate",
      value: s.saving_rate === null ? "N/A" : formatPercent(s.saving_rate),
      accent: MINT,
      color: INK,
    },
  ];
  rowOne.forEach((card, index) => {
    drawKpiCard(margin + index * (cardW + gap), y, cardW, cardH, card);
  });
  y += cardH + gap;

  const rowTwo: KpiCard[] = [
    { label: "Kekayaan bersih", value: formatRupiah(s.net_worth), accent: MINT, color: INK },
    { label: "Saldo dompet", value: formatRupiah(s.wallets_total), accent: BLUE, color: INK },
    { label: "Aset non-kas", value: formatRupiah(s.assets_total), accent: AMBER, color: INK },
    { label: "Nilai pasar portofolio", value: formatRupiah(s.portfolio_market_value), accent: LIME, color: INK },
  ];
  rowTwo.forEach((card, index) => {
    drawKpiCard(margin + index * (cardW + gap), y, cardW, cardH, card);
  });
  y += cardH + 14;

  const deltaIncome = s.income_delta_pct === null ? "N/A" : formatPercent(s.income_delta_pct);
  const deltaExpense = s.expense_delta_pct === null ? "N/A" : formatPercent(s.expense_delta_pct);
  const metaLine = `Jumlah transaksi: ${s.transaction_count} (${s.transfer_count} transfer)  ·  Pembanding ${data.period.comparisonLabel}: pemasukan ${formatRupiah(s.previous_income)}  ·  Perubahan pemasukan ${deltaIncome}  ·  Perubahan pengeluaran ${deltaExpense}`;
  const metaLines = doc.splitTextToSize(metaLine, contentWidth - 22) as string[];
  const metaH = 15 + metaLines.length * 9.5;
  doc.setFillColor(...MINT_SOFT);
  doc.roundedRect(margin, y, contentWidth, metaH, 6, 6, "F");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.6);
  doc.setTextColor(28, 72, 56);
  doc.text(metaLines, margin + 11, y + 15);
  y += metaH + 18;

  const addTable = (
    title: string,
    head: string[],
    body: Array<Array<string | number>>,
    rightColumns: number[] = [],
    emptyText = "Tidak ada data pada periode ini",
  ) => {
    ensureSpace(64);
    drawSectionTitle(title);
    if (body.length === 0) {
      doc.setFillColor(...SOFT);
      doc.roundedRect(margin, y, contentWidth, 26, 6, 6, "F");
      doc.setFont("helvetica", "italic");
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text(emptyText, margin + 11, y + 16.5);
      y += 26 + 18;
      return;
    }
    const columnStyles: Record<number, { halign: Align }> = {};
    for (const column of rightColumns) columnStyles[column] = { halign: "right" };
    const startPage = doc.getCurrentPageInfo().pageNumber;
    autoTable(doc, {
      startY: y,
      head: [head],
      body,
      theme: "plain",
      margin: { left: margin, right: margin, top: 66, bottom: 58 },
      styles: {
        font: "helvetica",
        fontSize: 7.8,
        cellPadding: { top: 4, bottom: 4, left: 5, right: 5 },
        textColor: INK,
        overflow: "linebreak",
        valign: "middle",
      },
      headStyles: {
        fillColor: DARK,
        textColor: [210, 245, 232],
        fontStyle: "bold",
        fontSize: 7.6,
        cellPadding: { top: 5, bottom: 5, left: 5, right: 5 },
        minCellHeight: 20,
      },
      alternateRowStyles: { fillColor: SOFT },
      columnStyles,
      rowPageBreak: "avoid",
      didDrawPage: () => {
        if (doc.getCurrentPageInfo().pageNumber > startPage) {
          drawContinuationHeader();
        }
      },
      didParseCell: (hookData) => {
        if (hookData.section === "body") {
          const raw = hookData.cell.raw;
          if (typeof raw === "string" && raw.trim().startsWith("-")) {
            hookData.cell.styles.textColor = DANGER;
          }
        }
      },
    });
    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
    y = finalY + 18;
  };

  addTable(
    "Pemasukan per Kategori",
    ["Kategori", "Nominal", "Porsi", "Periode Pembanding", "Perubahan"],
    data.income_categories.map((item) => [
      item.name,
      formatRupiah(item.amount),
      formatPercent(item.pct),
      formatRupiah(item.previous_amount),
      item.delta_pct === null ? "baru" : formatPercent(item.delta_pct),
    ]),
    [1, 2, 3, 4],
  );

  addTable(
    "Pengeluaran per Kategori",
    ["Kategori", "Nominal", "Porsi", "Periode Pembanding", "Perubahan"],
    data.expense_categories.map((item) => [
      item.name,
      formatRupiah(item.amount),
      formatPercent(item.pct),
      formatRupiah(item.previous_amount),
      item.delta_pct === null ? "baru" : formatPercent(item.delta_pct),
    ]),
    [1, 2, 3, 4],
  );

  addTable(
    "Dompet Aktif",
    ["Dompet", "Jenis", "Saldo", "Default"],
    data.wallets.map((wallet) => [
      wallet.name,
      wallet.type_label,
      formatRupiah(wallet.balance),
      wallet.is_default ? "Ya" : "-",
    ]),
    [2],
  );

  addTable(
    "Aset Non-Kas",
    ["Nama", "Kategori", "Perolehan", "Harga Perolehan", "Nilai Saat Ini", "Perubahan"],
    data.assets.map((asset) => [
      asset.name,
      asset.category,
      formatDateID(asset.purchase_date),
      formatRupiah(asset.purchase_price),
      asset.current_value === null ? "Belum divaluasi" : formatRupiah(asset.current_value),
      asset.gain === null ? "N/A" : `${formatRupiah(asset.gain, { signed: true })} (${formatPercent(asset.gain_pct)})`,
    ]),
    [3, 4, 5],
  );

  ensureSpace(86);
  drawSectionTitle("Ringkasan Portofolio");
  const portfolioLines = doc.splitTextToSize(
    `Nilai pasar ${formatRupiah(data.portfolio.market_value)}  ·  Biaya perolehan ${formatRupiah(data.portfolio.cost_basis)}  ·  Unrealized P/L ${formatRupiah(data.portfolio.unrealized_pl, { signed: true })} (${formatPercent(data.portfolio.unrealized_pl_pct)})\nRealized P/L ${formatRupiah(data.portfolio.realized_pl, { signed: true })}  ·  Dividen ${formatRupiah(data.portfolio.dividends_total)}  ·  Total return ${formatRupiah(data.portfolio.total_return, { signed: true })}`,
    contentWidth - 28,
  ) as string[];
  const portfolioH = 16 + portfolioLines.length * 10;
  doc.setFillColor(...MINT_SOFT);
  doc.roundedRect(margin, y, contentWidth, portfolioH, 6, 6, "F");
  doc.setFillColor(...MINT);
  doc.roundedRect(margin, y, 3.5, portfolioH, 1.75, 1.75, "F");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(28, 72, 56);
  doc.text(portfolioLines, margin + 14, y + 16);
  y += portfolioH + 18;

  addTable(
    "Portofolio Saham",
    ["Simbol", "Lots", "Avg Cost", "Harga", "Nilai Pasar", "Unrealized P/L", "Unrealized %", "Dividen"],
    data.portfolio.holdings.map((holding) => [
      holding.symbol,
      holding.lots,
      formatRupiah(holding.avg_cost_per_share),
      holding.last_price === null ? "-" : formatRupiah(holding.last_price),
      holding.market_value === null ? "-" : formatRupiah(holding.market_value),
      holding.unrealized_pl === null ? "-" : formatRupiah(holding.unrealized_pl, { signed: true }),
      formatPercent(holding.unrealized_pl_pct),
      formatRupiah(holding.dividends_total),
    ]),
    [1, 2, 3, 4, 5, 6, 7],
  );

  addTable(
    "Target Tabungan",
    ["Target", "Terkumpul", "Target Nominal", "Progress", "Tenggat", "Status"],
    data.goals.map((goal) => [
      goal.name,
      formatRupiah(goal.saved),
      formatRupiah(goal.target_amount),
      formatPercent(goal.progress_pct),
      formatDateID(goal.deadline),
      goal.status_label,
    ]),
    [1, 2, 3],
  );

  if (data.monthly.length > 1) {
    addTable(
      "Ringkasan Bulanan",
      ["Bulan", "Pemasukan", "Pengeluaran", "Arus Kas", "Saving Rate"],
      data.monthly.map((month) => [
        month.label,
        formatRupiah(month.income),
        formatRupiah(month.expense),
        formatRupiah(month.net, { signed: true }),
        month.saving_rate === null ? "N/A" : formatPercent(month.saving_rate),
      ]),
      [1, 2, 3, 4],
    );
  }

  ensureSpace(70);
  drawSectionTitle("Catatan");
  const noteLines = doc.splitTextToSize(
    "Transfer tidak dihitung sebagai pemasukan atau pengeluaran. Kekayaan bersih = saldo dompet + aset non-kas + nilai pasar portofolio. Angka mengikuti data aplikasi PantauDuit pada saat laporan dibuat.",
    contentWidth - 22,
  ) as string[];
  const noteH = 15 + noteLines.length * 9.8;
  doc.setFillColor(...SOFT);
  doc.roundedRect(margin, y, contentWidth, noteH, 6, 6, "F");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(noteLines, margin + 11, y + 15);
  y += noteH + 10;

  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.6);
    doc.line(margin, pageHeight - 44, pageWidth - margin, pageHeight - 44);

    drawLogoMark(doc, margin, pageHeight - 36, 12, { background: false });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.2);
    doc.setTextColor(...INK);
    doc.text("PantauDuit", margin + 16, pageHeight - 26);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(...MUTED);
    doc.text("Laporan dibuat otomatis oleh PantauDuit, bukan dokumen resmi.", margin + 16, pageHeight - 15);

    doc.setFillColor(...DARK);
    doc.roundedRect(pageWidth - margin - 64, pageHeight - 36, 64, 16, 8, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...MINT);
    doc.text(`Halaman ${page} / ${totalPages}`, pageWidth - margin - 32, pageHeight - 25.5, {
      align: "center",
    });
  }

  return doc.output("arraybuffer") as ArrayBuffer;
}
