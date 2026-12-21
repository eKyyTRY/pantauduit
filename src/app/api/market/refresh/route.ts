import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getGoldQuote } from "@/lib/market-data/gold";
import { getMarketDataSource, refreshQuotes } from "@/lib/market-data/refresh";
import { readJsonLimited, requireRouteAuth, routeClientKey } from "@/lib/api/guard";
import { checkRateLimit, rateLimitResponse } from "@/lib/api/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COOLDOWN_MS = 120_000;
const COOLDOWN_SECONDS = Math.round(COOLDOWN_MS / 1000);
const MAX_BODY_BYTES = 16 * 1024;
const SYMBOL_PATTERN = /^[A-Z0-9.^=-]{1,12}$/;
const fallbackLocks = new Map<string, number>();

interface CooldownResult {
  allowed: boolean;
  retryAfter: number;
}

async function claimRefreshCooldown(
  supabase: SupabaseClient | null,
  userId: string | null,
  key: string,
): Promise<CooldownResult> {
  if (supabase && userId) {
    try {
      const { data, error } = await supabase.rpc("claim_market_refresh", {
        p_cooldown_seconds: COOLDOWN_SECONDS,
      });
      if (!error && Array.isArray(data) && data.length > 0) {
        const row = data[0] as { allowed?: unknown; retry_after?: unknown };
        if (typeof row.allowed === "boolean") {
          return { allowed: row.allowed, retryAfter: Number(row.retry_after) || 0 };
        }
      }
    } catch {
      // Pakai kunci memori jika RPC belum tersedia.
    }
  }
  const now = Date.now();
  const last = fallbackLocks.get(key) ?? 0;
  if (now - last < COOLDOWN_MS) {
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil((COOLDOWN_MS - (now - last)) / 1000)),
    };
  }
  fallbackLocks.set(key, now);
  if (fallbackLocks.size > 5000) {
    for (const [lockKey, timestamp] of fallbackLocks) {
      if (now - timestamp > COOLDOWN_MS) fallbackLocks.delete(lockKey);
    }
  }
  return { allowed: true, retryAfter: 0 };
}

export async function POST(request: Request) {
  const auth = await requireRouteAuth();
  if (!auth.ok) return auth.response;

  const clientKey = routeClientKey(auth, request);
  const burst = checkRateLimit(`market-refresh:${clientKey}`, 10, 60_000);
  if (!burst.allowed) {
    return rateLimitResponse(burst.retryAfter, "Terlalu banyak permintaan refresh. Tunggu beberapa detik.");
  }

  const parsed = await readJsonLimited<{ symbols?: unknown }>(request, MAX_BODY_BYTES);
  if (!parsed.ok) return parsed.response;
  const symbols = Array.isArray(parsed.data.symbols)
    ? Array.from(
        new Set(
          parsed.data.symbols
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim().toUpperCase())
            .filter((item) => SYMBOL_PATTERN.test(item)),
        ),
      ).slice(0, 50)
    : [];

  const cooldown = await claimRefreshCooldown(auth.supabase, auth.user?.id ?? null, clientKey);
  if (!cooldown.allowed) {
    const retryAfter = Math.max(1, cooldown.retryAfter);
    return NextResponse.json(
      { error: `Tunggu ${retryAfter} detik sebelum refresh harga lagi.`, retryAfter },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }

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
    cooldown_seconds: COOLDOWN_SECONDS,
  });
}
