import { NextResponse } from "next/server";
import type { AppStore } from "@/lib/types";
import { AI_DAILY_QUOTA, AI_MAX_INPUT } from "@/lib/validation";
import { evaluateGuardrails } from "@/lib/ai/guardrails";
import { generateAssistantReply, type ChatHistoryItem } from "@/lib/ai/provider";
import { readJsonLimited, requireRouteAuth, routeClientKey } from "@/lib/api/guard";
import { checkRateLimit, rateLimitResponse } from "@/lib/api/rate-limit";
import { consumeAiQuota } from "@/lib/api/ai-quota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 2 * 1024 * 1024;

interface ChatBody {
  message?: unknown;
  history?: unknown;
  store?: unknown;
  pageContext?: unknown;
}

function chunkText(text: string): string[] {
  const words = text.match(/\S+\s*/g) ?? [text];
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += 3) {
    chunks.push(words.slice(i, i + 3).join(""));
  }
  return chunks;
}

export async function POST(request: Request) {
  const auth = await requireRouteAuth();
  if (!auth.ok) return auth.response;

  const clientKey = routeClientKey(auth, request);
  const burst = checkRateLimit(`ai-chat:${clientKey}`, 12, 60_000);
  if (!burst.allowed) {
    return rateLimitResponse(burst.retryAfter, "Terlalu banyak pesan. Tunggu beberapa detik lalu coba lagi.");
  }

  const parsed = await readJsonLimited<ChatBody>(request, MAX_BODY_BYTES);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) {
    return NextResponse.json({ error: "Tulis pertanyaan terlebih dahulu." }, { status: 400 });
  }
  if (message.length > AI_MAX_INPUT) {
    return NextResponse.json(
      { error: `Pesan terlalu panjang. Maksimal ${AI_MAX_INPUT.toLocaleString("id-ID")} karakter.` },
      { status: 400 },
    );
  }

  const store = body.store as AppStore | undefined;
  if (!store || typeof store !== "object" || !store.profile || !Array.isArray(store.transactions)) {
    return NextResponse.json({ error: "Data keuangan tidak ditemukan." }, { status: 400 });
  }

  const quota = await consumeAiQuota(auth.supabase, clientKey, AI_DAILY_QUOTA);
  if (!quota.allowed) {
    return NextResponse.json(
      { error: `Kuota ${AI_DAILY_QUOTA} pesan per hari sudah habis. Kuota direset tengah malam WIB.` },
      { status: 429 },
    );
  }

  const history: ChatHistoryItem[] = Array.isArray(body.history)
    ? (body.history as ChatHistoryItem[])
        .filter(
          (item) =>
            item &&
            (item.role === "user" || item.role === "assistant") &&
            typeof item.content === "string",
        )
        .slice(-10)
        .map((item) => ({ role: item.role, content: item.content.slice(0, 2000) }))
    : [];

  const pageContext =
    typeof body.pageContext === "string" ? body.pageContext.trim().slice(0, 240) : "";

  const guard = evaluateGuardrails(message);
  const reply = guard.blocked
    ? {
        text: guard.reply ?? "Pertanyaan tidak dapat diproses.",
        mode: "fallback" as const,
        period: "-",
        sources: [] as string[],
        blocked: true,
      }
    : await generateAssistantReply(store, message, history, pageContext);

  const encoder = new TextEncoder();
  const chunks = chunkText(reply.text);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (payload: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
      send({
        type: "meta",
        mode: reply.mode,
        period: reply.period,
        sources: reply.sources,
        blocked: reply.blocked,
      });
      for (const chunk of chunks) {
        send({ type: "delta", text: chunk });
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      send({ type: "done" });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
