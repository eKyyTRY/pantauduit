import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { ReportData } from "./data";
import { formatDateID, formatDateTimeID, formatPercent, formatRupiah } from "../format";

const NAVY: [number, number, number] = [17, 28, 46];
const INK: [number, number, number] = [15, 23, 42];
const MUTED: [number, number, number] = [100, 116, 139];
const EMERALD: [number, number, number] = [16, 185, 129];
const LINE: [number, number, number] = [226, 232, 240];

type Align = "left" | "right" | "center";

export function buildReportPdf(data: ReportData): ArrayBuffer {
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  let y = 48;

  doc.setFillColor(...EMERALD);
  doc.rect(0, 0, pageWidth, 6, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...EMERALD);
  doc.text("PantauDuit", margin, y);
  doc.setFontSize(13);
  doc.setTextColor(...INK);
  doc.text(data.period.label, margin, y + 22);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(`Pemilik: ${data.user_name}${data.is_demo ? " (data contoh)" : ""}`, margin, y + 38);
  doc.text(
    `Periode: ${formatDateID(data.period.start)} s.d. ${formatDateID(data.period.end)} (Asia/Jakarta)`,
    margin,
    y + 51,
  );
  doc.text(`Dibuat: ${formatDateTimeID(data.generated_at)}`, margin, y + 64);
  y += 84;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 64) {
      doc.addPage();
      y = 48;
    }
  };

  const addTable = (
    title: string,
    head: string[],
    body: Array<Array<string | number>>,
    rightColumns: number[] = [],
  ) => {
    ensureSpace(72);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...INK);
    doc.text(title, margin, y);
    y += 8;
    const rows =
      body.length > 0 ? body : [head.map((_, index) => (index === 0 ? "Tidak ada data pada periode ini" : "-"))];
    const columnStyles: Record<number, { halign: Align }> = {};
    for (const column of rightColumns) columnStyles[column] = { halign: "right" };
    autoTable(doc, {
      startY: y,
      head: [head],
      body: rows,
      margin: { left: margin, right: margin },
      styles: {
        font: "helvetica",
        fontSize: 8,
        cellPadding: 4,
        textColor: INK,
        lineColor: LINE,
        lineWidth: 0.5,
        overflow: "linebreak",
      },
      headStyles: { fillColor: NAVY, textColor: [248, 250, 252], fontStyle: "bold", fontSize: 8 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles,
    });
    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
    y = finalY + 18;
  };

  const s = data.summary;
  addTable(
    "Ringkasan",
    ["Metrik", "Nilai"],
    [
      ["Total pemasukan", formatRupiah(s.income)],
      ["Total pengeluaran", formatRupiah(s.expense)],
      ["Arus kas bersih", formatRupiah(s.net, { signed: true })],
      ["Saving rate", s.saving_rate === null ? "N/A" : formatPercent(s.saving_rate)],
      ["Jumlah transaksi", `${s.transaction_count} (${s.transfer_count} transfer)`],
      ["Total saldo dompet", formatRupiah(s.wallets_total)],
      ["Nilai aset non-kas", formatRupiah(s.assets_total)],
      ["Nilai pasar portofolio", formatRupiah(s.portfolio_market_value)],
      ["Kekayaan bersih", formatRupiah(s.net_worth)],
      [`Pembanding (${data.period.comparisonLabel}) pemasukan`, formatRupiah(s.previous_income)],
      [`Perubahan pemasukan`, s.income_delta_pct === null ? "N/A" : formatPercent(s.income_delta_pct)],
      [`Perubahan pengeluaran`, s.expense_delta_pct === null ? "N/A" : formatPercent(s.expense_delta_pct)],
    ],
    [1],
  );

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
    data.wallets.map((wallet) => [wallet.name, wallet.type_label, formatRupiah(wallet.balance), wallet.is_default ? "Ya" : "-"]),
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

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...INK);
  ensureSpace(46);
  doc.text(
    `Portofolio: nilai pasar ${formatRupiah(data.portfolio.market_value)}, biaya perolehan ${formatRupiah(data.portfolio.cost_basis)}, unrealized P/L ${formatRupiah(data.portfolio.unrealized_pl, { signed: true })} (${formatPercent(data.portfolio.unrealized_pl_pct)}), realized P/L ${formatRupiah(data.portfolio.realized_pl, { signed: true })}, dividen ${formatRupiah(data.portfolio.dividends_total)}, total return ${formatRupiah(data.portfolio.total_return, { signed: true })}.`,
    margin,
    y,
    { maxWidth: pageWidth - margin * 2 },
  );
  y += 26;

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

  ensureSpace(56);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...INK);
  doc.text("Catatan", margin, y);
  y += 14;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text(
    "Transfer tidak dihitung sebagai pemasukan atau pengeluaran. Kekayaan bersih = saldo dompet + aset non-kas + nilai pasar portofolio. Angka mengikuti data aplikasi PantauDuit pada saat laporan dibuat.",
    margin,
    y,
    { maxWidth: pageWidth - margin * 2 },
  );

  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(...LINE);
    doc.line(margin, pageHeight - 42, pageWidth - margin, pageHeight - 42);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text("Laporan dibuat otomatis oleh PantauDuit, bukan dokumen resmi.", margin, pageHeight - 28);
    doc.text(`Halaman ${page} dari ${totalPages}`, pageWidth - margin, pageHeight - 28, { align: "right" });
  }

  return doc.output("arraybuffer") as ArrayBuffer;
}
