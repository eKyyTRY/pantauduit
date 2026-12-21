import { NextResponse } from "next/server";
import { fetchHistory, isMockMarketData } from "@/lib/market-data/refresh";
import type { HistoryRange } from "@/lib/market-data/types";
import { requireRouteAuth, routeClientKey } from "@/lib/api/guard";
import { checkRateLimit, rateLimitResponse } from "@/lib/api/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RANGES: HistoryRange[] = ["1M", "3M", "6M", "1Y", "ALL"];
const SYMBOL_PATTERN = /^[A-Z0-9.^=-]{1,12}$/;

export async function GET(request: Request) {
  const auth = await requireRouteAuth();
  if (!auth.ok) return auth.response;
  const limit = checkRateLimit(`market-history:${routeClientKey(auth, request)}`, 60, 60_000);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfter, "Terlalu banyak permintaan riwayat harga. Tunggu beberapa detik.");
  }
  const url = new URL(request.url);
  const symbol = (url.searchParams.get("symbol") ?? "").trim().toUpperCase();
  const rangeParam = (url.searchParams.get("range") ?? "3M").trim().toUpperCase();
  if (!SYMBOL_PATTERN.test(symbol)) {
    return NextResponse.json({ error: "Simbol saham tidak valid." }, { status: 400 });
  }
  if (!(RANGES as string[]).includes(rangeParam)) {
    return NextResponse.json({ error: "Rentang riwayat tidak valid." }, { status: 400 });
  }
  const range = rangeParam as HistoryRange;
  try {
    const bars = await fetchHistory(symbol, range);
    return NextResponse.json({
      symbol,
      range,
      bars: bars.map((bar) => ({ date: bar.tradeDate, close: bar.close, source: bar.source })),
      source: bars[0]?.source ?? (isMockMarketData() ? "mock" : "provider"),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Riwayat harga gagal dimuat." },
      { status: 502 },
    );
  }
}
