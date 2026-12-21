import { NextResponse } from "next/server";
import { authorizeCron } from "@/lib/cron-auth";
import { getGoldQuote } from "@/lib/market-data/gold";
import { MASTER_SYMBOLS, refreshQuotes } from "@/lib/market-data/refresh";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(request: Request) {
  const auth = authorizeCron(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = getSupabaseAdminClient();
  let symbols = MASTER_SYMBOLS.slice(0, 50);
  if (admin) {
    const [holdingsResult, watchlistResult] = await Promise.all([
      admin.from("portfolio_transactions").select("symbol"),
      admin.from("watchlist").select("symbol"),
    ]);
    const relevant = new Set<string>();
    for (const row of holdingsResult.data ?? []) {
      if (typeof row.symbol === "string" && row.symbol) relevant.add(row.symbol.toUpperCase());
    }
    for (const row of watchlistResult.data ?? []) {
      if (typeof row.symbol === "string" && row.symbol) relevant.add(row.symbol.toUpperCase());
    }
    if (relevant.size > 0) symbols = Array.from(relevant);
  }

  const [result, goldResult] = await Promise.all([
    refreshQuotes(symbols, { force: true }),
    getGoldQuote({ force: true })
      .then((quote) => ({ gold: quote, error: null as string | null }))
      .catch((error: unknown) => ({
        gold: null,
        error: error instanceof Error ? error.message : "Harga emas tidak tersedia.",
      })),
  ]);
  let persisted = false;
  let persistError: string | null = null;
  if (admin && result.quotes.length > 0) {
    const rows = result.quotes.map((quote) => ({
      symbol: quote.symbol,
      last_price: quote.price,
      previous_close: quote.previousClose,
      last_price_at: quote.fetchedAt,
      price_source: quote.source,
    }));
    const { error } = await admin.from("stocks").upsert(rows, { onConflict: "symbol" });
    persisted = !error;
    persistError = error?.message ?? null;
  }

  return NextResponse.json({
    ok: true,
    source: result.source,
    refreshed: result.quotes.length,
    gold: goldResult.gold,
    gold_error: goldResult.error,
    skipped: result.skipped,
    persisted,
    persist_error: persistError,
    note: admin
      ? "Quote disimpan ke tabel stocks."
      : "Mode lokal: quote diambil lewat adapter server tanpa menulis ke database karena Supabase belum dikonfigurasi.",
    errors: result.errors,
  });
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
