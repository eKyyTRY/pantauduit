import test from "node:test";
import assert from "node:assert/strict";
import {
  buildReportData,
  resolveReportPeriod,
} from "../src/lib/export/data";
import { buildTransactionsCsv, csvEscape } from "../src/lib/export/csv";
import { contentTypeFor, csvFilename, reportFilename } from "../src/lib/export/filenames";
import { readExportRequest } from "../src/lib/export/request";
import { getRangeSummary } from "../src/lib/finance";
import { currentYearMonth, todayISO } from "../src/lib/format";
import { createDemoStore } from "../src/lib/seed";
import { MAX_REPORT_ROWS } from "../src/lib/validation";
import { addTx, makeStore } from "./helpers";

test("resolveReportPeriod: bulanan, tahunan, dan kustom", () => {
  const monthly = resolveReportPeriod({ kind: "monthly", year: 2026, month: 12 });
  assert.equal(monthly.ok, true);
  if (monthly.ok) {
    assert.equal(monthly.period.start, "2026-12-01");
    assert.equal(monthly.period.end, "2026-12-31");
    assert.equal(monthly.period.fileKey, "2026-12");
    assert.equal(monthly.period.label, "Laporan Bulanan Desember 2026");
    assert.equal(monthly.period.comparisonStart, "2026-11-01");
    assert.equal(monthly.period.comparisonEnd, "2026-11-30");
  }

  const yearly = resolveReportPeriod({ kind: "yearly", year: 2025 });
  assert.equal(yearly.ok, true);
  if (yearly.ok) {
    assert.equal(yearly.period.start, "2025-01-01");
    assert.equal(yearly.period.end, "2025-12-31");
    assert.equal(yearly.period.months.length, 12);
    assert.equal(yearly.period.comparisonStart, "2024-01-01");
  }

  const custom = resolveReportPeriod({ kind: "custom", start: "2026-01-10", end: "2026-01-19" });
  assert.equal(custom.ok, true);
  if (custom.ok) {
    assert.equal(custom.period.comparisonStart, "2025-12-31");
    assert.equal(custom.period.comparisonEnd, "2026-01-09");
  }
});

test("resolveReportPeriod menolak input tidak valid", () => {
  assert.equal(resolveReportPeriod({ kind: "monthly", year: 2026, month: 13 }).ok, false);
  assert.equal(resolveReportPeriod({ kind: "yearly", year: 1999 }).ok, false);
  assert.equal(resolveReportPeriod({ kind: "custom", start: "2026-02-10", end: "2026-02-01" }).ok, false);
  assert.equal(resolveReportPeriod({ kind: "custom", start: "2020-01-01", end: "2026-01-01" }).ok, false);
  assert.equal(resolveReportPeriod({ kind: "custom", start: "2026-01-01", end: "2999-01-01" }).ok, false);
  assert.equal(resolveReportPeriod({ kind: "custom", start: "1/1/2026", end: "2026-01-02" }).ok, false);
});

test("nama file dan content type export", () => {
  const monthly = resolveReportPeriod({ kind: "monthly", year: 2026, month: 12 });
  assert.equal(monthly.ok, true);
  if (!monthly.ok) return;
  assert.equal(reportFilename(monthly.period, "pdf"), "PantauDuit_Laporan_Bulanan_2026-12.pdf");
  assert.equal(reportFilename(monthly.period, "xlsx"), "PantauDuit_Laporan_Bulanan_2026-12.xlsx");
  assert.equal(csvFilename(monthly.period), "PantauDuit_Transaksi_2026-12-01_2026-12-31.csv");
  assert.equal(contentTypeFor("pdf"), "application/pdf");
  assert.equal(contentTypeFor("csv"), "text/csv; charset=utf-8");
  assert.ok(contentTypeFor("xlsx").includes("spreadsheetml"));
});

test("buildReportData konsisten dengan engine untuk data contoh", () => {
  const store = createDemoStore();
  const { year, month } = currentYearMonth();
  const resolved = resolveReportPeriod({ kind: "monthly", year, month });
  assert.equal(resolved.ok, true);
  if (!resolved.ok) return;
  const report = buildReportData(store, resolved.period);
  const range = getRangeSummary(store, `${todayISO().slice(0, 7)}-01`, todayISO());
  assert.equal(report.summary.income, 8_000_000);
  assert.equal(report.summary.expense, 5_000_000);
  assert.equal(report.summary.net, 3_000_000);
  assert.equal(report.summary.saving_rate, 37.5);
  assert.equal(report.summary.transaction_count, range.transaction_count);
  assert.ok(report.summary.transfer_count > 0);
  assert.equal(report.summary.wallets_total, 25_500_000);
  assert.equal(report.summary.assets_total, 25_700_000);
  assert.equal(report.summary.portfolio_market_value, 23_075_000);
  assert.equal(report.summary.net_worth, 74_275_000);
  assert.equal(report.income_categories.reduce((sum, item) => sum + item.amount, 0), 8_000_000);
  assert.equal(report.expense_categories.reduce((sum, item) => sum + item.amount, 0), 5_000_000);
  assert.equal(report.portfolio.market_value, 23_075_000);
  assert.equal(report.portfolio.cost_basis, 22_500_000);
  assert.equal(report.portfolio.dividends_total, 345_000);
  assert.equal(report.transactions.every((tx) => tx.occurred_at.slice(0, 10) >= resolved.period.start && tx.occurred_at.slice(0, 10) <= resolved.period.end), true);
});

test("CSV aman untuk koma, kutip, baris baru, dan memuat BOM", () => {
  assert.equal(csvEscape('Kopi, "enak"'), '"Kopi, ""enak"""');
  assert.equal(csvEscape("baris1\nbaris2"), '"baris1\nbaris2"');
  assert.equal(csvEscape(25000), "25000");

  const store = makeStore();
  addTx(store, {
    type: "expense",
    amount: 25_000,
    wallet_id: "w-bank",
    description: 'Kopi, "enak"\nsekali',
    occurred_at: "2026-01-05T12:00:00+07:00",
  });
  addTx(store, {
    type: "transfer",
    amount: 100_000,
    wallet_id: "w-bank",
    to_wallet_id: "w-cash",
    description: "Pindah dana",
    occurred_at: "2026-01-06T12:00:00+07:00",
  });
  const csv = buildTransactionsCsv(store, store.transactions);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes("tanggal,jenis,kategori,dompet,dompet_tujuan,nominal,metode_pembayaran,deskripsi"));
  assert.ok(csv.includes('"Kopi, ""enak""\nsekali"'));
  assert.ok(csv.includes(",Transfer,-,Bank,Tunai,100000,"));
});

test("batas 10.000 baris transaksi terdeteksi", () => {
  const store = makeStore();
  for (let i = 0; i < MAX_REPORT_ROWS + 1; i += 1) {
    addTx(store, {
      type: "expense",
      amount: 1000,
      wallet_id: "w-bank",
      occurred_at: "2026-01-05T12:00:00+07:00",
      category_id: "cat-exp-food",
    });
  }
  const resolved = resolveReportPeriod({ kind: "monthly", year: 2026, month: 1 });
  assert.equal(resolved.ok, true);
  if (!resolved.ok) return;
  const report = buildReportData(store, resolved.period);
  assert.equal(report.transactions.length, MAX_REPORT_ROWS + 1);
  assert.ok(report.transactions.length > MAX_REPORT_ROWS);
});

test("readExportRequest memvalidasi body permintaan", async () => {
  const store = createDemoStore();
  const badJson = await readExportRequest(new Request("http://localhost/api/export/pdf", { method: "POST", body: "{" }));
  assert.equal(badJson.ok, false);
  if (!badJson.ok) assert.equal(badJson.status, 400);

  const missing = await readExportRequest(
    new Request("http://localhost/api/export/pdf", { method: "POST", body: JSON.stringify({ period: { kind: "monthly", year: 2026, month: 12 } }) }),
  );
  assert.equal(missing.ok, false);

  const badPeriod = await readExportRequest(
    new Request("http://localhost/api/export/pdf", {
      method: "POST",
      body: JSON.stringify({ store, period: { kind: "monthly", year: 2026, month: 20 } }),
    }),
  );
  assert.equal(badPeriod.ok, false);

  const ok = await readExportRequest(
    new Request("http://localhost/api/export/pdf", {
      method: "POST",
      body: JSON.stringify({ store, period: { kind: "monthly", year: 2026, month: 12 } }),
    }),
  );
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.period.fileKey, "2026-12");
});

test("builder PDF dan Excel menghasilkan file valid dengan logo dan sheet lengkap", async () => {
  const { buildReportPdf } = await import("../src/lib/export/pdf");
  const { buildReportXlsx } = await import("../src/lib/export/xlsx");
  const ExcelJS = (await import("exceljs")).default;
  const store = createDemoStore();
  const { year, month } = currentYearMonth();
  const resolved = resolveReportPeriod({ kind: "monthly", year, month });
  assert.equal(resolved.ok, true);
  if (!resolved.ok) return;
  const report = buildReportData(store, resolved.period);

  const pdf = Buffer.from(buildReportPdf(report));
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");

  const xlsx = Buffer.from(await buildReportXlsx(store, report));
  assert.equal(xlsx.subarray(0, 2).toString(), "PK");

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(xlsx as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const names = workbook.worksheets.map((sheet) => sheet.name);
  for (const name of ["Ringkasan", "Pemasukan", "Pengeluaran", "Transfer", "Dompet", "Aset", "Portofolio", "Goals"]) {
    assert.ok(names.includes(name), `Sheet ${name} harus ada`);
  }
  assert.ok((workbook.model.media?.length ?? 0) > 0, "Logo harus tertanam di workbook");
});
