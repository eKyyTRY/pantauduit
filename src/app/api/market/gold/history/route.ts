import { NextResponse } from "next/server";
import { getGoldHistory, isGoldMockMode } from "@/lib/market-data/gold";
import type { HistoryRange } from "@/lib/market-data/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RANGES: HistoryRange[] = ["1M", "3M", "6M", "1Y", "ALL"];

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rangeParam = (url.searchParams.get("range") ?? "3M").trim().toUpperCase();
  if (!(RANGES as string[]).includes(rangeParam)) {
    return NextResponse.json({ error: "Rentang riwayat tidak valid." }, { status: 400 });
  }
  const range = rangeParam as HistoryRange;
  try {
    const points = await getGoldHistory(range);
    return NextResponse.json({
      range,
      points,
      source: isGoldMockMode() ? "mock" : "provider",
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Riwayat harga emas gagal dimuat." },
      { status: 502 },
    );
  }
}
