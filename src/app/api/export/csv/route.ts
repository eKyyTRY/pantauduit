import { NextResponse } from "next/server";
import { MAX_REPORT_ROWS } from "@/lib/validation";
import { buildReportData } from "@/lib/export/data";
import { buildTransactionsCsv } from "@/lib/export/csv";
import { contentTypeFor, csvFilename } from "@/lib/export/filenames";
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
  const csv = buildTransactionsCsv(parsed.store, data.transactions);
  const filename = csvFilename(parsed.period);
  return new Response(csv, {
    headers: {
      "Content-Type": contentTypeFor("csv"),
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
