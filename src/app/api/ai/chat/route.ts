import { NextResponse } from "next/server";
import type { AppStore } from "@/lib/types";
import { AI_MAX_INPUT } from "@/lib/validation";
import { evaluateGuardrails } from "@/lib/ai/guardrails";
import { parseAiCommand } from "@/lib/ai/commands";
import { generateAssistantReply, type AssistantReply, type ChatHistoryItem } from "@/lib/ai/provider";
import { cleanAssistantText } from "@/lib/ai/text";
import { readJsonLimited, requireRouteAuth, routeClientKey } from "@/lib/api/guard";
import { checkRateLimit, rateLimitResponse } from "@/lib/api/rate-limit";
import { consumeMonthlyQuota } from "@/lib/api/plan-quota";
import { getPlanInfoForUser } from "@/lib/subscriptions";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { featureMessage } from "@/lib/entitlements";
import { setDisplayPreferences } from "@/lib/format";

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

  setDisplayPreferences({ currency: store.profile.currency, locale: store.profile.locale });

  if (!(await isFeatureEnabled("ai_assistant"))) {
    return NextResponse.json({ error: "Fitur AI sedang dinonaktifkan sementara oleh admin." }, { status: 403 });
  }
  const { entitlements } = await getPlanInfoForUser(auth.supabase, auth.user?.id ?? null);
  if (entitlements.aiMessagesPerMonth <= 0) {
    return NextResponse.json(
      { error: featureMessage(entitlements, "AI Assistant") },
      { status: 403 },
    );
  }
  const quota = await consumeMonthlyQuota(
    auth.supabase,
    auth.user?.id ?? null,
    "ai_chat",
    entitlements.aiMessagesPerMonth,
    "AI Assistant",
    entitlements,
  );
  if (!quota.allowed) {
    return NextResponse.json(
      { error: quota.error ?? "Kuota AI bulan ini sudah habis." },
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
  let reply: AssistantReply;
  if (guard.blocked) {
    reply = {
      text: guard.reply ?? "Pertanyaan tidak dapat diproses.",
      mode: "fallback",
      period: "-",
      sources: [],
      blocked: true,
    };
  } else {
    const parsedCommand = parseAiCommand(store, message);
    if (parsedCommand.status === "command") {
      reply = {
        text: parsedCommand.command.summary,
        mode: "fallback",
        period: "-",
        sources: [],
        blocked: false,
        action: parsedCommand.command,
      };
    } else if (parsedCommand.status === "clarify") {
      reply = {
        text: parsedCommand.text,
        mode: "fallback",
        period: "-",
        sources: [],
        blocked: false,
      };
    } else {
      reply = await generateAssistantReply(store, message, history, pageContext);
    }
  }

  const encoder = new TextEncoder();
  const chunks = chunkText(cleanAssistantText(reply.text));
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
      if (reply.action) {
        send({ type: "action", action: reply.action });
      }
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
