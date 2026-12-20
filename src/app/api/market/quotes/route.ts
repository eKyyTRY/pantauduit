import { NextResponse } from "next/server";
import { getGoldQuote } from "@/lib/market-data/gold";
import { getMarketDataSource, refreshQuotes } from "@/lib/market-data/refresh";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SYMBOL_PATTERN = /^[A-Z0-9.^=-]{1,12}$/;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const symbols = Array.from(
    new Set(
      (url.searchParams.get("symbols") ?? "")
        .split(",")
        .map((item) => item.trim().toUpperCase())
        .filter((item) => SYMBOL_PATTERN.test(item)),
    ),
  ).slice(0, 50);
  const includeGold = url.searchParams.get("gold") !== "0";
  const force = url.searchParams.get("force") === "1";

  const [quoteResult, goldResult] = await Promise.all([
    symbols.length > 0
      ? refreshQuotes(symbols, { force })
      : Promise.resolve({ quotes: [], source: "provider" as const, skipped: false, errors: [] as string[] }),
    includeGold
      ? getGoldQuote({ force })
          .then((quote) => ({ gold: quote, error: null as string | null }))
          .catch((error: unknown) => ({
            gold: null,
            error: error instanceof Error ? error.message : "Harga emas tidak tersedia.",
          }))
      : Promise.resolve({ gold: null, error: null as string | null }),
  ]);

  return NextResponse.json({
    quotes: quoteResult.quotes.map((quote) => ({
      symbol: quote.symbol,
      price: quote.price,
      previous_close: quote.previousClose,
      change: quote.change,
      change_pct: quote.changePct,
      fetched_at: quote.fetchedAt,
      source: quote.source,
      delayed: quote.delayed,
    })),
    gold: goldResult.gold,
    source: symbols.length > 0 ? quoteResult.source : getMarketDataSource() === "mock" ? "mock" : "provider",
    skipped: quoteResult.skipped,
    errors: [...quoteResult.errors, ...(goldResult.error ? [`GOLD: ${goldResult.error}`] : [])],
  });
}
