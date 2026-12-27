import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { getAdminContext, writeAdminAudit } from "@/lib/admin/auth";
import { loadAdminAuditLogs, loadAdminRevenueReport } from "@/lib/admin/data";
import { PLAN_NAMES, type PlanCode } from "@/lib/entitlements";
import { formatDateTimeID } from "@/lib/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  if (typeof value === "number") return String(value);
  let text = typeof value === "string" ? value : JSON.stringify(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function toCsv(rows: unknown[][]): string {
  return `\ufeff${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

function dateStamp(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value ?? "2026";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

function styleHeader(sheet: ExcelJS.Worksheet, columnCount: number): void {
  const row = sheet.getRow(1);
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  for (let col = 1; col <= columnCount; col += 1) {
    const cell = row.getCell(col);
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF08110E" } };
    cell.alignment = { vertical: "middle" };
  }
  sheet.views = [{ state: "frozen", ySplit: 1 }];
}

export async function GET(request: Request) {
  const context = await getAdminContext();
  if (!context) {
    return NextResponse.json({ error: "Akses admin diperlukan." }, { status: 401 });
  }
  const url = new URL(request.url);
  const type = url.searchParams.get("type") === "audit" ? "audit" : "revenue";
  const format = url.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";

  try {
    if (type === "audit") {
      const filters = {
        action: url.searchParams.get("action") ?? undefined,
        adminEmail: url.searchParams.get("adminEmail") ?? undefined,
        targetId: url.searchParams.get("targetId") ?? undefined,
        from: url.searchParams.get("from") ?? undefined,
        to: url.searchParams.get("to") ?? undefined,
        limit: 1000,
      };
      const rows = await loadAdminAuditLogs(context.admin, filters);
      await writeAdminAudit(context.admin, context.user, {
        action: "audit.export",
        targetType: "audit_log",
        details: { format, filters: { ...filters, limit: undefined }, rows: rows.length },
      });
      const filename = `pantauduit-audit-log-${dateStamp()}.${format}`;
      if (format === "csv") {
        const csv = toCsv([
          ["Waktu", "Admin", "Aksi", "Tipe Target", "ID Target", "Detail"],
          ...rows.map((row) => [
            formatDateTimeID(row.createdAt),
            row.adminEmail ?? "-",
            row.action,
            row.targetType ?? "-",
            row.targetId ?? "-",
            JSON.stringify(row.details),
          ]),
        ]);
        return new Response(csv, {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="${filename}"`,
            "Cache-Control": "no-store",
          },
        });
      }
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "PantauDuit";
      workbook.created = new Date();
      const sheet = workbook.addWorksheet("Audit Log");
      sheet.addRow(["Waktu", "Admin", "Aksi", "Tipe Target", "ID Target", "Detail"]);
      for (const row of rows) {
        sheet.addRow([
          formatDateTimeID(row.createdAt),
          row.adminEmail ?? "-",
          row.action,
          row.targetType ?? "-",
          row.targetId ?? "-",
          JSON.stringify(row.details),
        ]);
      }
      styleHeader(sheet, 6);
      sheet.columns = [
        { width: 22 },
        { width: 28 },
        { width: 28 },
        { width: 18 },
        { width: 38 },
        { width: 70 },
      ];
      const buffer = await workbook.xlsx.writeBuffer();
      return new Response(buffer as ArrayBuffer, {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const report = await loadAdminRevenueReport(context.admin, 12);
    await writeAdminAudit(context.admin, context.user, {
      action: "revenue.export",
      targetType: "revenue_report",
      details: { format, months: report.months.length },
    });
    const filename = `pantauduit-pendapatan-${dateStamp()}.${format}`;
    if (format === "csv") {
      const rows: unknown[][] = [
        ["Bulan", "Pendapatan", "Order Lunas", "Diskon", "Refund", "Order Refund"],
        ...report.months.map((month) => [
          month.label,
          month.revenue,
          month.paidOrders,
          month.discount,
          month.refundedAmount,
          month.refundedOrders,
        ]),
        ["Total", report.totalRevenue, report.totalPaidOrders, report.totalDiscount, report.totalRefunded, report.refundedOrders],
        [],
        ["Paket", "Pendapatan"],
        ...Object.entries(report.byPlan).map(([plan, amount]) => [PLAN_NAMES[plan as PlanCode] ?? plan, amount]),
        [],
        ["Order Gagal", report.failedOrders],
      ];
      const csv = toCsv(rows);
      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "PantauDuit";
    workbook.created = new Date();
    const summary = workbook.addWorksheet("Ringkasan");
    summary.addRow(["Bulan", "Pendapatan", "Order Lunas", "Diskon", "Refund", "Order Refund"]);
    for (const month of report.months) {
      summary.addRow([
        month.label,
        month.revenue,
        month.paidOrders,
        month.discount,
        month.refundedAmount,
        month.refundedOrders,
      ]);
    }
    summary.addRow([
      "Total",
      report.totalRevenue,
      report.totalPaidOrders,
      report.totalDiscount,
      report.totalRefunded,
      report.refundedOrders,
    ]);
    styleHeader(summary, 6);
    summary.columns = [
      { width: 14 },
      { width: 18 },
      { width: 14 },
      { width: 16 },
      { width: 16 },
      { width: 14 },
    ];
    summary.getColumn(2).numFmt = '"Rp"#,##0';
    summary.getColumn(4).numFmt = '"Rp"#,##0';
    summary.getColumn(5).numFmt = '"Rp"#,##0';

    const plans = workbook.addWorksheet("Per Paket");
    plans.addRow(["Paket", "Pendapatan"]);
    for (const [plan, amount] of Object.entries(report.byPlan)) {
      plans.addRow([PLAN_NAMES[plan as PlanCode] ?? plan, amount]);
    }
    styleHeader(plans, 2);
    plans.columns = [{ width: 18 }, { width: 18 }];
    plans.getColumn(2).numFmt = '"Rp"#,##0';

    const orders = workbook.addWorksheet("Pesanan Terbaru");
    orders.addRow(["Waktu", "Email", "Paket", "Siklus", "Nominal", "Status", "Voucher"]);
    for (const order of report.recentOrders) {
      orders.addRow([
        formatDateTimeID(order.createdAt),
        order.email,
        PLAN_NAMES[order.planCode as PlanCode] ?? order.planCode,
        order.planCode === "catat"
          ? "Sekali bayar (selamanya)"
          : order.billingCycle === "yearly"
            ? "Tahunan"
            : "Bulanan",
        order.amount,
        order.status,
        order.voucherCode ?? "-",
      ]);
    }
    styleHeader(orders, 7);
    orders.columns = [
      { width: 22 },
      { width: 30 },
      { width: 12 },
      { width: 12 },
      { width: 16 },
      { width: 12 },
      { width: 16 },
    ];
    orders.getColumn(5).numFmt = '"Rp"#,##0';

    const buffer = await workbook.xlsx.writeBuffer();
    return new Response(buffer as ArrayBuffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[admin/export] gagal membuat ekspor:", error);
    return NextResponse.json({ error: "Ekspor gagal dibuat. Coba lagi." }, { status: 500 });
  }
}
