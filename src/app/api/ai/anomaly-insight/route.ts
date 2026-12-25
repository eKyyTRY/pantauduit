import { NextResponse } from "next/server";
import type { AppStore } from "@/lib/types";
import { generateAnomalyInsight } from "@/lib/ai/provider";
import { readJsonLimited, requireRouteAuth, routeClientKey } from "@/lib/api/guard";
import { checkRateLimit, rateLimitResponse } from "@/lib/api/rate-limit";
import { getPlanInfoForUser } from "@/lib/subscriptions";
import { isFeatureEnabled } from "@/lib/feature-flags";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 2 * 1024 * 1024;

interface Body {
  store?: unknown;
  anomalyId?: unknown;
  hideBalances?: unknown;
}

export async function POST(request: Request) {
  const auth = await requireRouteAuth();
  if (!auth.ok) return auth.response;

  if (!(await isFeatureEnabled("ai_assistant"))) {
    return NextResponse.json({ text: "", mode: "fallback" });
  }
  const { entitlements } = await getPlanInfoForUser(auth.supabase, auth.user?.id ?? null);
  if (!entitlements.advancedAnalytics) {
    return NextResponse.json({ text: "", mode: "fallback" });
  }

  const clientKey = routeClientKey(auth, request);
  const limit = checkRateLimit(`ai-anomaly:${clientKey}`, 10, 60 * 60 * 1000);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfter, "Terlalu banyak permintaan prediksi. Coba lagi nanti.");
  }

  const parsed = await readJsonLimited<Body>(request, MAX_BODY_BYTES);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  if (body.hideBalances === true) {
    return NextResponse.json({ text: "", mode: "fallback" });
  }

  const store = body.store as AppStore | undefined;
  if (!store || typeof store !== "object" || !store.profile || !Array.isArray(store.transactions)) {
    return NextResponse.json({ error: "Data keuangan tidak ditemukan." }, { status: 400 });
  }

  const anomalyId = typeof body.anomalyId === "string" ? body.anomalyId : undefined;

  try {
    const result = await generateAnomalyInsight(store, anomalyId);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ text: "", mode: "fallback" });
  }
}
