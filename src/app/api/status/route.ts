import { NextResponse } from "next/server";
import { isLlmConfigured } from "@/lib/ai/provider";
import { isGoldMockMode } from "@/lib/market-data/gold";
import { getMarketDataSource } from "@/lib/market-data/refresh";
import { getTelegramConfig } from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const supabaseConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  return NextResponse.json({
    marketData: getMarketDataSource(),
    gold: isGoldMockMode() ? "mock" : "provider",
    llm: isLlmConfigured() ? "configured" : "fallback",
    supabase: supabaseConfigured,
    persistence: supabaseConfigured ? "supabase" : "local",
    telegram: Boolean(getTelegramConfig()),
  });
}
