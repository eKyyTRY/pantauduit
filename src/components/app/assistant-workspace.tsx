"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  History,
  MessageSquareText,
  Plus,
  Send,
  Square,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ConfirmDialog, PageHeader, StatusBadge } from "@/components/controls";
import { EmptyState, PageSkeleton } from "@/components/states";
import { useStore } from "@/lib/store";
import { sanitizeStoreForAi } from "@/lib/ai/tools";
import { AI_DAILY_QUOTA, AI_MAX_INPUT } from "@/lib/validation";
import { formatDateTimeID, relativeTimeID, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AiConversation, AiMessage } from "@/lib/types";

export const SUGGESTED_QUESTIONS = [
  "Bagaimana kondisi keuangan saya bulan ini?",
  "Berapa total kekayaan saya saat ini?",
  "Saham apa yang memberikan keuntungan terbesar?",
  "Berapa pengeluaran terbesar bulan ini?",
  "Berapa lama lagi target tabungan saya tercapai?",
  "Bagaimana perkembangan aset saya selama enam bulan terakhir?",
  "Kategori apa yang pengeluarannya naik paling tinggi bulan ini?",
];

function wibDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

interface StreamingState {
  conversationId: string;
  content: string;
  meta?: AiMessage["meta"];
}

export function AssistantWorkspace({ conversationId }: { conversationId?: string }) {
  const {
    store,
    ready,
    createConversation,
    appendMessage,
    deleteConversation,
  } = useStore();
  const router = useRouter();

  const [newActiveId, setNewActiveId] = useState<string | null>(null);
  const activeId = conversationId ?? newActiveId;

  const [input, setInput] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [streaming, setStreaming] = useState<StreamingState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AiConversation | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const isNewConversationRef = useRef(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const conversations = useMemo(
    () => [...store.ai_conversations].sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    [store.ai_conversations],
  );

  const conversation = activeId ? store.ai_conversations.find((item) => item.id === activeId) : undefined;

  const usedToday = useMemo(() => {
    const today = todayISO();
    let count = 0;
    for (const conv of store.ai_conversations) {
      for (const message of conv.messages) {
        if (message.role === "user" && wibDate(message.created_at) === today) count += 1;
      }
    }
    return count;
  }, [store.ai_conversations]);

  const quotaLeft = Math.max(0, AI_DAILY_QUOTA - usedToday);
  const messageCount = conversation?.messages.length ?? 0;
  const streamText = streaming?.content ?? "";

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messageCount, streamText, activeId]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (!ready) return <PageSkeleton />;

  if (conversationId && !conversation) {
    return (
      <div className="space-y-6">
        <PageHeader title="Percakapan tidak ditemukan" backHref="/assistant" />
        <EmptyState
          icon={<MessageSquareText className="size-5" aria-hidden="true" />}
          title="Percakapan tidak ditemukan"
          description="Percakapan mungkin sudah dihapus. Mulai percakapan baru untuk bertanya tentang keuangan Anda."
          action={
            <Link
              href="/assistant"
              className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Mulai percakapan baru
            </Link>
          }
        />
      </div>
    );
  }

  const startNewConversation = () => {
    if (streaming) return;
    setNewActiveId(null);
    setStreamError(null);
    setInputError(null);
    setHistoryOpen(false);
    if (conversationId) router.push("/assistant");
    else inputRef.current?.focus();
  };

  const sendMessage = async (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || streaming) return;
    if (text.length > AI_MAX_INPUT) {
      setInputError(`Pesan terlalu panjang (${text.length.toLocaleString("id-ID")} karakter). Maksimal ${AI_MAX_INPUT.toLocaleString("id-ID")} karakter.`);
      return;
    }
    if (quotaLeft <= 0) {
      setInputError(
        `Kuota ${AI_DAILY_QUOTA} pesan per hari sudah habis. Kuota direset tengah malam WIB.`,
      );
      return;
    }
    setInputError(null);
    setStreamError(null);

    let convId = activeId;
    if (!convId) {
      convId = createConversation(text.slice(0, 48));
      setNewActiveId(convId);
      isNewConversationRef.current = true;
    }

    const history = (conversation?.messages ?? [])
      .slice(-10)
      .map((message) => ({ role: message.role, content: message.content }));

    appendMessage(convId, { role: "user", content: text });
    setInput("");

    const controller = new AbortController();
    abortRef.current = controller;
    let content = "";
    let meta: AiMessage["meta"] | undefined;
    setStreaming({ conversationId: convId, content: "" });

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: text,
          history,
          store: sanitizeStoreForAi(store),
          userMessagesToday: usedToday,
        }),
      });

      if (!response.ok || !response.body) {
        let errorMessage = "Asisten gagal menjawab. Coba lagi beberapa saat.";
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload?.error) errorMessage = payload.error;
        } catch {
          // Respons bukan JSON; pakai pesan umum.
        }
        setStreamError(errorMessage);
        setStreaming(null);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;

      while (!finished) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newlineIndex = buffer.indexOf("\n");
        while (newlineIndex >= 0) {
          const line = buffer.slice(0, newlineIndex).trim();
          buffer = buffer.slice(newlineIndex + 1);
          newlineIndex = buffer.indexOf("\n");
          if (!line) continue;
          try {
            const event = JSON.parse(line) as {
              type?: string;
              text?: string;
              mode?: "fallback" | "llm";
              period?: string;
              sources?: string[];
            };
            if (event.type === "meta") {
              const nextMeta = { mode: event.mode, period: event.period, sources: event.sources };
              meta = nextMeta;
              setStreaming((prev) => (prev ? { ...prev, meta: nextMeta } : prev));
            } else if (event.type === "delta" && typeof event.text === "string") {
              content += event.text;
              const nextContent = content;
              setStreaming((prev) => (prev ? { ...prev, content: nextContent } : prev));
            } else if (event.type === "done") {
              finished = true;
            }
          } catch {
            // Abaikan baris yang tidak bisa diparse.
          }
        }
      }

      if (content.trim()) {
        appendMessage(convId, { role: "assistant", content: content.trim(), meta });
      } else if (!controller.signal.aborted) {
        setStreamError("Asisten tidak mengembalikan jawaban. Coba lagi.");
      }
    } catch (error) {
      const aborted =
        controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError");
      if (aborted) {
        if (content.trim()) {
          appendMessage(convId, { role: "assistant", content: content.trim(), meta });
        } else {
          setStreamError("Jawaban dihentikan sebelum selesai.");
        }
      } else {
        setStreamError("Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.");
      }
    } finally {
      setStreaming(null);
      abortRef.current = null;
      if (isNewConversationRef.current && convId) {
        isNewConversationRef.current = false;
        router.replace(`/assistant/${convId}`);
      }
    }
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void sendMessage();
    }
  };

  const handleDelete = (conv: AiConversation) => {
    deleteConversation(conv.id);
    toast.success("Percakapan dihapus.");
    setDeleteTarget(null);
    if (conv.id === activeId) {
      if (conversationId) router.push("/assistant");
      else setNewActiveId(null);
    }
  };

  const conversationList = (
    <div className="space-y-3">
      <Button type="button" className="h-10 w-full rounded-xl" onClick={startNewConversation}>
        <Plus className="size-4" aria-hidden="true" />
        Percakapan Baru
      </Button>
      {conversations.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-3 text-xs text-muted-foreground">
          Belum ada percakapan. Riwayat percakapan akan muncul di sini.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {conversations.map((conv) => {
            const isActive = conv.id === activeId;
            return (
              <li key={conv.id} className="flex items-center gap-1">
                <Link
                  href={`/assistant/${conv.id}`}
                  onClick={() => {
                    setNewActiveId(null);
                    setHistoryOpen(false);
                  }}
                  className={cn(
                    "min-w-0 flex-1 rounded-xl border px-3 py-2 transition-colors",
                    isActive
                      ? "border-primary/40 bg-primary/10"
                      : "border-transparent hover:border-line hover:bg-surface-2",
                  )}
                >
                  <span className="block truncate text-sm font-medium text-ink">{conv.title}</span>
                  <span className="block text-xs text-muted-foreground">
                    {conv.messages.length} pesan · {relativeTimeID(conv.updated_at)}
                  </span>
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-9 shrink-0 text-muted-foreground hover:text-danger"
                  aria-label={`Hapus percakapan ${conv.title}`}
                  onClick={() => setDeleteTarget(conv)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  const streamingHere = streaming !== null && streaming.conversationId === activeId;
  const messages = conversation?.messages ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Assistant"
        description="Tanya kondisi keuangan Anda berdasarkan data CatatDuit. Angka diambil dari tool perhitungan, bukan dikarang AI."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-xl border-line lg:hidden"
              onClick={() => setHistoryOpen(true)}
            >
              <History className="size-4" aria-hidden="true" />
              Riwayat
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="hidden h-10 rounded-xl border-line lg:inline-flex"
              onClick={startNewConversation}
              disabled={Boolean(streaming)}
            >
              <Plus className="size-4" aria-hidden="true" />
              Percakapan Baru
            </Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="card-panel hidden h-fit p-4 lg:block" aria-label="Daftar percakapan">
          {conversationList}
        </aside>

        <section className="card-panel flex min-h-[560px] flex-col p-4 sm:p-5" aria-label="Percakapan AI">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-ink">
                {conversation ? conversation.title : "Percakapan baru"}
              </h2>
              <p className="text-xs text-muted-foreground">
                {conversation
                  ? `Dibuat ${formatDateTimeID(conversation.created_at)}`
                  : "Pilih salah satu pertanyaan saran atau tulis pertanyaan Anda sendiri."}
              </p>
            </div>
            <StatusBadge tone={quotaLeft > 0 ? "neutral" : "danger"}>
              Kuota hari ini: {usedToday}/{AI_DAILY_QUOTA}
            </StatusBadge>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto pr-1" aria-live="polite">
            {messages.length === 0 && !streamingHere ? (
              <div className="flex h-full flex-col items-center justify-center gap-4 py-8 text-center">
                <div className="flex size-12 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <MessageSquareText className="size-5" aria-hidden="true" />
                </div>
                <div className="max-w-md space-y-1">
                  <p className="text-sm font-semibold text-ink">Apa yang ingin Anda ketahui tentang keuangan Anda?</p>
                  <p className="text-xs text-muted-foreground">
                    {store.is_demo
                      ? "Anda sedang memakai data contoh, jadi jawaban memakai angka fiktif berlabel data contoh."
                      : "Asisten membaca data dompet, transaksi, aset, target, dan portofolio Anda."}
                  </p>
                </div>
              </div>
            ) : null}

            {messages.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}

            {streamingHere ? (
              <MessageBubble
                message={{
                  id: "streaming",
                  role: "assistant",
                  content: streaming?.content ?? "",
                  created_at: new Date().toISOString(),
                  meta: streaming?.meta,
                }}
                streaming
              />
            ) : null}
            <div ref={endRef} />
          </div>

          {streamError ? (
            <p role="alert" className="mt-3 rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
              {streamError}
            </p>
          ) : null}

          <div className="mt-4 space-y-3 border-t border-line pt-4">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Pertanyaan saran</p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_QUESTIONS.map((question) => (
                  <button
                    key={question}
                    type="button"
                    disabled={Boolean(streaming) || quotaLeft <= 0}
                    onClick={() => void sendMessage(question)}
                    className="rounded-full border border-line bg-surface-2 px-3 py-1.5 text-left text-xs text-ink transition-colors hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                void sendMessage();
              }}
              className="space-y-2"
            >
              <label htmlFor="assistant-input" className="sr-only">
                Tulis pertanyaan untuk AI Assistant
              </label>
              <Textarea
                id="assistant-input"
                ref={inputRef}
                value={input}
                onChange={(event) => {
                  setInput(event.target.value);
                  if (inputError) setInputError(null);
                }}
                onKeyDown={handleKeyDown}
                placeholder={
                  quotaLeft <= 0
                    ? "Kuota pesan hari ini sudah habis."
                    : "Contoh: Berapa pengeluaran terbesar bulan ini?"
                }
                rows={2}
                disabled={Boolean(streaming) || quotaLeft <= 0}
                aria-invalid={inputError ? true : undefined}
                aria-describedby="assistant-input-hint"
                className="min-h-20 rounded-xl border-line bg-surface-2 px-3 py-2 text-sm text-ink"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p
                  id="assistant-input-hint"
                  className={cn(
                    "text-xs",
                    inputError || input.length > AI_MAX_INPUT ? "text-danger" : "text-muted-foreground",
                  )}
                >
                  {inputError ??
                    (quotaLeft <= 0
                      ? `Kuota ${AI_DAILY_QUOTA} pesan per hari sudah habis. Kuota direset tengah malam WIB.`
                      : `${input.length}/${AI_MAX_INPUT} karakter · Enter untuk kirim, Shift+Enter baris baru`)}
                </p>
                {streaming ? (
                  <Button type="button" variant="outline" className="h-10 rounded-xl border-line" onClick={stopStreaming}>
                    <Square className="size-4" aria-hidden="true" />
                    Hentikan
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    className="h-10 rounded-xl px-4"
                    disabled={!input.trim() || quotaLeft <= 0}
                  >
                    <Send className="size-4" aria-hidden="true" />
                    Kirim
                  </Button>
                )}
              </div>
            </form>

            <p className="text-xs text-muted-foreground">
              Jawaban bersifat informasi, bukan rekomendasi investasi. Jika model AI tidak tersedia atau gagal, asisten
              memakai ringkasan deterministik berlabel &quot;Mode ringkasan otomatis&quot;. Email, nomor rekening,
              deskripsi transaksi, dan lampiran tidak dikirim ke model AI.
            </p>
          </div>
        </section>
      </div>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="left" className="w-[88%] max-w-sm overflow-y-auto border-line bg-surface p-4 sm:max-w-sm">
          <SheetHeader className="p-0 pb-3">
            <SheetTitle className="text-base font-semibold text-ink">Riwayat percakapan</SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">
              Pilih percakapan lama atau mulai yang baru.
            </SheetDescription>
          </SheetHeader>
          {conversationList}
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Hapus percakapan?"
        description={
          deleteTarget
            ? `Percakapan "${deleteTarget.title}" beserta ${deleteTarget.messages.length} pesannya akan dihapus permanen.`
            : ""
        }
        confirmLabel="Hapus percakapan"
        onConfirm={() => {
          if (deleteTarget) handleDelete(deleteTarget);
        }}
      />
    </div>
  );
}

function MessageBubble({ message, streaming = false }: { message: AiMessage; streaming?: boolean }) {
  const isUser = message.role === "user";
  const meta = message.meta;
  return (
    <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[92%] space-y-2 rounded-2xl border px-4 py-3 text-sm sm:max-w-[85%]",
          isUser ? "border-line bg-surface-2 text-ink" : "border-line bg-bg text-ink",
        )}
      >
        <p className="whitespace-pre-wrap break-words leading-relaxed">
          {message.content}
          {streaming ? (
            <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-primary align-middle" aria-hidden="true" />
          ) : null}
        </p>
        {!isUser ? (
          <div className="space-y-1 border-t border-line pt-2 text-xs text-muted-foreground">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={meta?.mode === "llm" ? "info" : "neutral"}>
                {meta?.mode === "llm" ? "Mode AI" : "Mode ringkasan otomatis"}
              </StatusBadge>
              {meta?.period && meta.period !== "-" ? <span>Periode: {meta.period}</span> : null}
              {!streaming ? <span>{formatDateTimeID(message.created_at)}</span> : <span>Menyusun jawaban...</span>}
            </div>
            {meta?.sources && meta.sources.length > 0 ? (
              <p className="break-words">Sumber: {meta.sources.join("; ")}</p>
            ) : null}
          </div>
        ) : (
          <p className="text-right text-xs text-muted-foreground">{formatDateTimeID(message.created_at)}</p>
        )}
      </div>
    </div>
  );
}
