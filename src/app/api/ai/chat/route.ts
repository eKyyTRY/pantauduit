import { NextResponse } from "next/server";
import type { AppStore } from "@/lib/types";
import { AI_DAILY_QUOTA, AI_MAX_INPUT } from "@/lib/validation";
import { evaluateGuardrails } from "@/lib/ai/guardrails";
import { generateAssistantReply, type ChatHistoryItem } from "@/lib/ai/provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ChatBody {
  message?: unknown;
  history?: unknown;
  store?: unknown;
  userMessagesToday?: unknown;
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
  let body: ChatBody;
  try {
    body = (await request.json()) as ChatBody;
  } catch {
    return NextResponse.json({ error: "Format permintaan tidak valid." }, { status: 400 });
  }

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

  const used =
    typeof body.userMessagesToday === "number" && Number.isFinite(body.userMessagesToday)
      ? Math.max(0, Math.floor(body.userMessagesToday))
      : 0;
  if (used >= AI_DAILY_QUOTA) {
    return NextResponse.json(
      { error: `Kuota ${AI_DAILY_QUOTA} pesan per hari sudah habis. Kuota direset tengah malam WIB.` },
      { status: 429 },
    );
  }

  const store = body.store as AppStore | undefined;
  if (!store || typeof store !== "object" || !store.profile || !Array.isArray(store.transactions)) {
    return NextResponse.json({ error: "Data keuangan tidak ditemukan." }, { status: 400 });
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
    : [];

  const guard = evaluateGuardrails(message);
  const reply = guard.blocked
    ? {
        text: guard.reply ?? "Pertanyaan tidak dapat diproses.",
        mode: "fallback" as const,
        period: "-",
        sources: [] as string[],
        blocked: true,
      }
    : await generateAssistantReply(store, message, history);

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
