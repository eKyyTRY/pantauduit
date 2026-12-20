import { NextResponse } from "next/server";
import { getGoldQuote } from "@/lib/market-data/gold";
import { getMarketDataSource, refreshQuotes } from "@/lib/market-data/refresh";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COOLDOWN_MS = 60_000;
const lastRefresh = new Map<string, number>();

export async function POST(request: Request) {
  let body: { symbols?: unknown; userId?: unknown };
  try {
    body = (await request.json()) as { symbols?: unknown; userId?: unknown };
  } catch {
    return NextResponse.json({ error: "Format permintaan tidak valid." }, { status: 400 });
  }
  const symbols = Array.isArray(body.symbols)
    ? body.symbols
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim().toUpperCase())
        .filter(Boolean)
        .slice(0, 50)
    : [];

  const key = typeof body.userId === "string" && body.userId ? body.userId : "anon";
  const now = Date.now();
  const last = lastRefresh.get(key) ?? 0;
  if (now - last < COOLDOWN_MS) {
    const retryAfter = Math.max(1, Math.ceil((COOLDOWN_MS - (now - last)) / 1000));
    return NextResponse.json(
      { error: `Tunggu ${retryAfter} detik sebelum refresh harga lagi.`, retryAfter },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }
  lastRefresh.set(key, now);

  const [result, goldResult] = await Promise.all([
    symbols.length > 0
      ? refreshQuotes(symbols, { force: true })
      : Promise.resolve({ quotes: [], source: "provider" as const, skipped: false, errors: [] as string[] }),
    getGoldQuote({ force: true })
      .then((quote) => ({ gold: quote, error: null as string | null }))
      .catch((error: unknown) => ({
        gold: null,
        error: error instanceof Error ? error.message : "Harga emas tidak tersedia.",
      })),
  ]);

  return NextResponse.json({
    quotes: result.quotes.map((quote) => ({
      symbol: quote.symbol,
      price: quote.price,
      previous_close: quote.previousClose,
      change: quote.change,
      change_pct: quote.changePct,
      fetched_at: quote.fetchedAt,
      source: quote.source,
    })),
    gold: goldResult.gold,
    gold_error: goldResult.error,
    source: symbols.length > 0 ? result.source : getMarketDataSource() === "mock" ? "mock" : "provider",
    skipped: result.skipped,
    errors: result.errors,
    cooldown_seconds: Math.round(COOLDOWN_MS / 1000),
  });
}
