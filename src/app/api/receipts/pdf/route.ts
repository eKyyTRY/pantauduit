import { NextResponse } from "next/server";
import { buildReceiptPdf, receiptFilename } from "@/lib/receipt";
import type { AppStore, Transaction } from "@/lib/types";
import { readJsonLimited, requireRouteAuth, routeClientKey } from "@/lib/api/guard";
import { checkRateLimit, rateLimitResponse } from "@/lib/api/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 8 * 1024 * 1024;

export async function POST(request: Request) {
  const auth = await requireRouteAuth();
  if (!auth.ok) return auth.response;
  const limit = checkRateLimit(`receipts:${routeClientKey(auth, request)}`, 30, 60_000);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfter, "Terlalu banyak permintaan struk. Tunggu beberapa detik.");
  }
  const parsedBody = await readJsonLimited<{ store?: unknown; transactionId?: unknown; transactionIds?: unknown }>(
    request,
    MAX_BODY_BYTES,
  );
  if (!parsedBody.ok) return parsedBody.response;
  const body = parsedBody.data;
  const store = body.store as AppStore | undefined;
  if (
    !store ||
    typeof store !== "object" ||
    !store.profile ||
    !Array.isArray(store.transactions) ||
    !Array.isArray(store.wallets) ||
    !Array.isArray(store.categories)
  ) {
    return NextResponse.json({ error: "Data keuangan tidak ditemukan." }, { status: 400 });
  }

  const rawIds = Array.isArray(body.transactionIds)
    ? body.transactionIds
    : typeof body.transactionId === "string"
      ? [body.transactionId]
      : [];
  const ids = Array.from(
    new Set(rawIds.filter((value): value is string => typeof value === "string" && value.length > 0)),
  );
  if (ids.length === 0) {
    return NextResponse.json({ error: "Transaksi tidak dipilih." }, { status: 400 });
  }

  const transactions: Transaction[] = [];
  for (const id of ids) {
    const transaction = store.transactions.find((tx) => tx.id === id);
    if (!transaction) {
      return NextResponse.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
    }
    if (transaction.type !== "expense") {
      return NextResponse.json({ error: "Struk hanya tersedia untuk transaksi pengeluaran." }, { status: 400 });
    }
    transactions.push(transaction);
  }

  const buffer = buildReceiptPdf(store, transactions);
  const filename = receiptFilename(transactions);
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
