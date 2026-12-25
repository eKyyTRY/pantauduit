import { NextResponse } from "next/server";
import type { AppStore } from "@/lib/types";
import { MAX_RECEIPT_BYTES } from "@/lib/validation";
import { evaluateGuardrails } from "@/lib/ai/guardrails";
import { buildReceiptDraft, extractReceiptFromImage, validateReceiptImageDataUrl } from "@/lib/ai/receipt";
import { readJsonLimited, requireRouteAuth, routeClientKey } from "@/lib/api/guard";
import { checkRateLimit, rateLimitResponse } from "@/lib/api/rate-limit";
import { consumeMonthlyQuota } from "@/lib/api/plan-quota";
import { getPlanInfoForUser } from "@/lib/subscriptions";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { featureMessage } from "@/lib/entitlements";
import { setDisplayPreferences } from "@/lib/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 8 * 1024 * 1024;

interface ReceiptBody {
  image?: unknown;
  caption?: unknown;
  store?: unknown;
}

export async function POST(request: Request) {
  const auth = await requireRouteAuth();
  if (!auth.ok) return auth.response;

  const clientKey = routeClientKey(auth, request);
  const burst = checkRateLimit(`ai-receipt:${clientKey}`, 8, 60_000);
  if (!burst.allowed) {
    return rateLimitResponse(burst.retryAfter, "Terlalu banyak gambar. Tunggu beberapa detik lalu coba lagi.");
  }

  const parsed = await readJsonLimited<ReceiptBody>(request, MAX_BODY_BYTES);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  const image = typeof body.image === "string" ? body.image.trim() : "";
  if (!image) {
    return NextResponse.json({ error: "Pilih gambar struk terlebih dahulu." }, { status: 400 });
  }
  if (image.length > Math.ceil((MAX_RECEIPT_BYTES * 4) / 3) + 200) {
    return NextResponse.json({ error: "Ukuran gambar maksimal 5 MB." }, { status: 413 });
  }
  const imageError = validateReceiptImageDataUrl(image);
  if (imageError) {
    return NextResponse.json({ error: imageError }, { status: 400 });
  }

  const caption = typeof body.caption === "string" ? body.caption.trim().slice(0, 240) : "";
  if (caption) {
    const guard = evaluateGuardrails(caption);
    if (guard.blocked) {
      return NextResponse.json(
        { error: guard.reply ?? "Keterangan gambar tidak dapat diproses." },
        { status: 400 },
      );
    }
  }

  const store = body.store as AppStore | undefined;
  if (!store || typeof store !== "object" || !store.profile || !Array.isArray(store.transactions)) {
    return NextResponse.json({ error: "Data keuangan tidak ditemukan." }, { status: 400 });
  }

  setDisplayPreferences({ currency: store.profile.currency, locale: store.profile.locale });

  if (!(await isFeatureEnabled("ai_assistant"))) {
    return NextResponse.json({ error: "Fitur AI sedang dinonaktifkan sementara oleh admin." }, { status: 403 });
  }
  const { entitlements } = await getPlanInfoForUser(auth.supabase, auth.user?.id ?? null);
  if (entitlements.receiptScansPerMonth <= 0) {
    return NextResponse.json(
      { error: featureMessage(entitlements, "scan struk") },
      { status: 403 },
    );
  }
  const quota = await consumeMonthlyQuota(
    auth.supabase,
    auth.user?.id ?? null,
    "receipt_scan",
    entitlements.receiptScansPerMonth,
    "scan struk",
    entitlements,
  );
  if (!quota.allowed) {
    return NextResponse.json(
      { error: quota.error ?? "Kuota scan struk bulan ini sudah habis." },
      { status: 429 },
    );
  }

  const extracted = await extractReceiptFromImage(store, image, caption);
  if (!extracted.ok) {
    return NextResponse.json({ error: extracted.error }, { status: 422 });
  }

  const draft = buildReceiptDraft(store, extracted.extraction, {
    caption,
    idempotencyKey: crypto.randomUUID(),
  });

  if (draft.kind === "clarify") {
    return NextResponse.json({ message: draft.text, draft });
  }

  return NextResponse.json({
    message:
      draft.kind === "wallet_balance"
        ? "Aku sudah membaca gambarnya. Ada angka saldo yang bisa diperbarui, cek dulu ya."
        : "Aku sudah membaca gambarnya. Ini draf transaksinya, cek dulu sebelum disimpan.",
    draft,
  });
}
