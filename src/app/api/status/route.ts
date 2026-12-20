import { NextResponse } from "next/server";
import { isLlmConfigured } from "@/lib/ai/provider";
import { isGoldMockMode } from "@/lib/market-data/gold";
import { getMarketDataSource } from "@/lib/market-data/refresh";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    marketData: getMarketDataSource(),
    gold: isGoldMockMode() ? "mock" : "provider",
    llm: isLlmConfigured() ? "configured" : "fallback",
    supabase: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    persistence: "local",
  });
}
