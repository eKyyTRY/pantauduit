import { NextResponse } from "next/server";
import { MAX_REPORT_ROWS } from "@/lib/validation";
import { buildReportData } from "@/lib/export/data";
import { buildReportXlsx } from "@/lib/export/xlsx";
import { contentTypeFor, reportFilename } from "@/lib/export/filenames";
import { readExportRequest } from "@/lib/export/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const parsed = await readExportRequest(request);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  const data = buildReportData(parsed.store, parsed.period);
  if (data.transactions.length > MAX_REPORT_ROWS) {
    return NextResponse.json(
      { error: `Jumlah transaksi melebihi ${MAX_REPORT_ROWS.toLocaleString("id-ID")} baris. Persempit rentang laporan.` },
      { status: 400 },
    );
  }
  const buffer = await buildReportXlsx(parsed.store, data);
  const filename = reportFilename(parsed.period, "xlsx");
  return new Response(buffer, {
    headers: {
      "Content-Type": contentTypeFor("xlsx"),
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
