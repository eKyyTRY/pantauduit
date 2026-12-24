"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  History,
  MessageSquareText,
  Plus,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/controls";
import { useStore } from "@/lib/store";
import { buildPageContextText, getPageAiContext } from "@/lib/ai/page-context";
import type { AiCommand } from "@/lib/ai/commands";
import { cleanAssistantText } from "@/lib/ai/text";
import { sanitizeStoreForAi } from "@/lib/ai/tools";
import { AI_DAILY_QUOTA, AI_MAX_INPUT } from "@/lib/validation";
import { formatDateTimeID, relativeTimeID, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ActionResult, AiConversation, AiMessage } from "@/lib/types";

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

export function AiChatWidget() {
  const {
    store,
    ready,
    createConversation,
    appendMessage,
    deleteConversation,
    saveTransaction,
    saveBudget,
    saveReminder,
    saveGoal,
    saveWallet,
    setWalletBalance,
    saveCategory,
    addContribution,
  } = useStore();
  const pathname = usePathname();
  const page = useMemo(() => getPageAiContext(pathname), [pathname]);

  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"chat" | "history">("chat");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newDraft, setNewDraft] = useState(false);
  const [input, setInput] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [streaming, setStreaming] = useState<StreamingState | null>(null);
  const [optimisticUser, setOptimisticUser] = useState<AiMessage | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AiConversation | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const sendingRef = useRef(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const conversations = useMemo(
    () => [...store.ai_conversations].sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    [store.ai_conversations],
  );
  const activeIdExists = activeId
    ? store.ai_conversations.some((item) => item.id === activeId)
    : false;
  // Default ke percakapan terbaru (riwayat lama); draft baru hanya saat pengguna menekan "+".
  const currentId = newDraft ? null : activeIdExists ? activeId : (conversations[0]?.id ?? null);
  const conversation = currentId
    ? store.ai_conversations.find((item) => item.id === currentId)
    : undefined;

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
  const streamingHere =
    streaming !== null &&
    (streaming.conversationId === currentId || streaming.conversationId === "__pending__");
  const messages = conversation?.messages ?? [];
  const visibleMessages = optimisticUser
    ? (() => {
        const last = messages[messages.length - 1];
        if (last && last.role === "user" && last.content === optimisticUser.content) {
          return messages.slice(0, -1);
        }
        return messages;
      })()
    : messages;

  useEffect(() => {
    if (!open) return;
    endRef.current?.scrollIntoView({ block: "end" });
  }, [open, messageCount, streamText, currentId, view, optimisticUser?.id]);

  useEffect(() => {
    if (!open || view !== "chat") return;
    // Di perangkat sentuh jangan fokus otomatis agar keyboard dan zoom bawaan
    // browser tidak langsung terbuka saat panel dibuka.
    if (typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches) return;
    inputRef.current?.focus();
  }, [open, view]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (!ready) return null;

  const executeAction = async (action: AiCommand): Promise<ActionResult> => {
    switch (action.kind) {
      case "create_transaction":
        return saveTransaction(action.payload, { idempotencyKey: action.idempotency_key });
      case "create_budget":
        return saveBudget(action.payload, action.target_id);
      case "create_reminder":
        return saveReminder(action.payload);
      case "create_goal":
        return saveGoal(action.payload);
      case "create_wallet":
        return saveWallet(action.payload);
      case "update_wallet_balance":
        return setWalletBalance(action.target_id, action.payload.target_balance);
      case "create_category":
        return saveCategory(action.payload);
      case "add_contribution":
        return addContribution(action.payload.goal_id, action.payload.input);
    }
  };

  const startNewConversation = () => {
    if (streaming) return;
    setNewDraft(true);
    setActiveId(null);
    setView("chat");
    setStreamError(null);
    setInputError(null);
    if (!window.matchMedia("(pointer: coarse)").matches) inputRef.current?.focus();
  };

  const sendMessage = async (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || streaming || sendingRef.current) return;
    sendingRef.current = true;
    if (text.length > AI_MAX_INPUT) {
      setInputError(
        `Pesan terlalu panjang (${text.length.toLocaleString("id-ID")} karakter). Maksimal ${AI_MAX_INPUT.toLocaleString("id-ID")} karakter.`,
      );
      sendingRef.current = false;
      return;
    }
    if (quotaLeft <= 0) {
      setInputError(
        `Kuota ${AI_DAILY_QUOTA} pesan per hari sudah habis. Kuota direset tengah malam WIB.`,
      );
      sendingRef.current = false;
      return;
    }
    setInputError(null);
    setStreamError(null);
    setOpen(true);
    setView("chat");

    const optimisticId = "optimistic-user";
    const optimisticMessage: AiMessage = {
      id: optimisticId,
      role: "user",
      content: text,
      created_at: "",
    };
    setOptimisticUser(optimisticMessage);
    setInput("");
    setStreaming({ conversationId: currentId ?? "__pending__", content: "" });

    const history = (conversation?.messages ?? [])
      .slice(-10)
      .map((message) => ({ role: message.role, content: message.content }));

    let convId = currentId;
    if (!convId) {
      const createdId = await createConversation(text.slice(0, 48));
      if (!createdId) {
        setStreamError("Percakapan gagal dibuat. Coba lagi beberapa saat.");
        setOptimisticUser(null);
        setStreaming(null);
        sendingRef.current = false;
        return;
      }
      convId = createdId;
      setNewDraft(false);
      setActiveId(createdId);
      setStreaming((prev) => (prev ? { ...prev, conversationId: createdId } : prev));
    }

    const appendPromise = appendMessage(convId, { role: "user", content: text });
    void appendPromise.then((messageId) => {
      if (!messageId) setStreamError("Pesan gagal disimpan.");
      setOptimisticUser((prev) => (prev?.id === optimisticId ? null : prev));
    });

    const controller = new AbortController();
    abortRef.current = controller;
    let content = "";
    let meta: AiMessage["meta"] | undefined;
    let action: AiCommand | null = null;

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: text,
          history,
          store: sanitizeStoreForAi(store),
          pageContext: buildPageContextText(pathname),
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
              action?: AiCommand;
            };
            if (event.type === "meta") {
              const nextMeta = { mode: event.mode, period: event.period, sources: event.sources };
              meta = nextMeta;
              setStreaming((prev) => (prev ? { ...prev, meta: nextMeta } : prev));
            } else if (event.type === "action" && event.action) {
              action = event.action;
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

      if (action && !controller.signal.aborted) {
        const result = await executeAction(action);
        if (!result.ok) {
          content = `Gagal menyimpan: ${result.error ?? "coba lagi beberapa saat."}`;
        } else if (result.message) {
          toast.success(result.message);
          if (!content.trim()) content = action.summary;
        }
      }

      await appendPromise;
      if (content.trim()) {
        await appendMessage(convId, { role: "assistant", content: content.trim(), meta });
      } else if (!controller.signal.aborted) {
        setStreamError("Asisten tidak mengembalikan jawaban. Coba lagi.");
      }
    } catch (error) {
      const aborted =
        controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError");
      if (aborted) {
        await appendPromise;
        if (content.trim()) {
          await appendMessage(convId, { role: "assistant", content: content.trim(), meta });
        } else {
          setStreamError("Jawaban dihentikan sebelum selesai.");
        }
      } else {
        setStreamError("Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.");
      }
    } finally {
      setOptimisticUser((prev) => (prev?.id === optimisticId ? null : prev));
      setStreaming(null);
      abortRef.current = null;
      sendingRef.current = false;
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    event.stopPropagation();
    void sendMessage();
  };

  const handleDelete = async (conv: AiConversation) => {
    const result = await deleteConversation(conv.id);
    if (!result.ok) {
      toast.error(result.error ?? "Percakapan gagal dihapus.");
      setDeleteTarget(null);
      return;
    }
    toast.success("Percakapan dihapus.");
    setDeleteTarget(null);
    if (conv.id === currentId) {
      setActiveId(null);
      setNewDraft(false);
      setView("chat");
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen((current) => {
            const next = !current;
            if (next) {
              setView("chat");
              setActiveId(null);
              setNewDraft(false);
              setStreamError(null);
              setInputError(null);
            }
            return next;
          });
        }}
        aria-label={open ? "Tutup AI Assistant" : "Buka AI Assistant"}
        aria-expanded={open}
        className={cn(
          "fixed bottom-[calc(84px+env(safe-area-inset-bottom))] right-4 z-40 flex h-14 items-center justify-center gap-2 rounded-full border transition-all md:bottom-6 md:right-24",
          open
            ? "w-14 border-line bg-surface-2 text-ink shadow-[0_14px_32px_-10px_rgba(0,0,0,0.65)] hover:bg-surface-3"
            : "w-14 border-primary/50 bg-gradient-to-br from-primary via-primary to-[#8ff7d4] px-0 text-primary-foreground shadow-[0_16px_38px_-8px_rgba(52,217,163,0.7)] hover:brightness-105 sm:w-auto sm:px-4",
        )}
      >
        {open ? (
          <X className="size-6" aria-hidden="true" />
        ) : (
          <>
            <span className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-foreground/15">
              <Sparkles className="size-[18px]" aria-hidden="true" />
            </span>
            <span className="hidden pr-1 text-sm font-semibold tracking-tight sm:inline">Tanya AI</span>
            <span
              className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full border-2 border-bg bg-brand-blue text-xs font-bold leading-none text-white"
              aria-hidden="true"
            >
              AI
            </span>
          </>
        )}
      </button>

      {open ? (
        <section
          role="dialog"
          aria-label="AI Assistant PantauDuit"
          className="fixed bottom-[calc(148px+env(safe-area-inset-bottom))] left-3 right-3 z-50 flex h-[min(64dvh,560px)] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)] md:bottom-24 md:left-auto md:right-5 md:h-[min(72vh,620px)] md:w-[400px]"
        >
          <header className="flex items-center gap-2 border-b border-line bg-surface-2/60 px-3 py-2.5">
            {view === "history" ? (
              <button
                type="button"
                onClick={() => setView("chat")}
                aria-label="Kembali ke percakapan"
                className="flex size-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-surface-3 hover:text-ink"
              >
                <ArrowLeft className="size-[18px]" aria-hidden="true" />
              </button>
            ) : (
              <span className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary/30 to-brand-blue/25 text-primary ring-1 ring-primary/30">
                <Sparkles className="size-5" aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">
                {view === "history" ? "Riwayat percakapan" : "Asisten PantauDuit"}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {view === "history"
                  ? `${conversations.length} percakapan`
                  : `${page.label} · sisa ${quotaLeft}/${AI_DAILY_QUOTA} pesan`}
              </p>
            </div>
            {view === "chat" ? (
              <>
                <button
                  type="button"
                  onClick={startNewConversation}
                  disabled={Boolean(streaming)}
                  aria-label="Percakapan baru"
                  title="Percakapan baru"
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-surface-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Plus className="size-[18px]" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setView("history")}
                  aria-label="Riwayat percakapan"
                  title="Riwayat percakapan"
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-surface-3 hover:text-ink"
                >
                  <History className="size-[18px]" aria-hidden="true" />
                </button>
              </>
            ) : null}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup AI Assistant"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-surface-3 hover:text-ink"
            >
              <X className="size-[18px]" aria-hidden="true" />
            </button>
          </header>

          {view === "history" ? (
            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              <Button
                type="button"
                className="h-10 w-full rounded-xl"
                onClick={startNewConversation}
                disabled={Boolean(streaming)}
              >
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
                    const isActive = conv.id === currentId;
                    return (
                      <li key={conv.id} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveId(conv.id);
                            setNewDraft(false);
                            setView("chat");
                            setStreamError(null);
                            setInputError(null);
                          }}
                          className={cn(
                            "min-w-0 flex-1 rounded-xl border px-3 py-2 text-left transition-colors",
                            isActive
                              ? "border-primary/40 bg-primary/10"
                              : "border-transparent hover:border-line hover:bg-surface-2",
                          )}
                        >
                          <span className="block truncate text-sm font-medium text-ink">{conv.title}</span>
                          <span className="block text-xs text-muted-foreground">
                            {conv.messages.length} pesan · {relativeTimeID(conv.updated_at)}
                          </span>
                        </button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-10 shrink-0 text-muted-foreground hover:text-danger"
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
          ) : (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto p-3" aria-live="polite">
                {messages.length === 0 && !streamingHere && !optimisticUser ? (
                  <div className="flex h-full flex-col justify-center gap-4 py-2">
                    <div className="flex items-start gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                        <MessageSquareText className="size-5" aria-hidden="true" />
                      </span>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-ink">Halo, aku Asisten PantauDuit</p>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          Tanya kondisi keuanganmu, atau langsung suruh aku catat pengeluaran, pemasukan, transfer,
                          anggaran, pengingat, target tabungan, dan dompet. {page.description}
                        </p>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <p className="section-label">Coba tanya atau perintah</p>
                      <div className="flex flex-col gap-1.5">
                        {page.questions.map((question) => (
                          <button
                            key={question}
                            type="button"
                            disabled={Boolean(streaming) || quotaLeft <= 0}
                            onClick={() => void sendMessage(question)}
                            className="rounded-xl border border-line bg-surface-2 px-3 py-2 text-left text-xs leading-relaxed text-ink transition-colors hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {question}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}

                {visibleMessages.map((message) => (
                  <MessageBubble key={message.id} message={message} />
                ))}

                {optimisticUser ? <MessageBubble key={optimisticUser.id} message={optimisticUser} /> : null}

                {streamingHere ? (
                  <MessageBubble
                    message={{
                      id: "streaming",
                      role: "assistant",
                      content: streaming?.content ?? "",
                      created_at: "",
                      meta: streaming?.meta,
                    }}
                    streaming
                  />
                ) : null}
                <div ref={endRef} />
              </div>

              {streamError ? (
                <p
                  role="alert"
                  className="mx-3 mb-2 rounded-xl border border-danger/30 bg-danger/10 p-2.5 text-xs text-danger"
                >
                  {streamError}
                </p>
              ) : null}

              <div className="space-y-2 border-t border-line p-3">
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void sendMessage();
                  }}
                  className="flex items-end gap-2"
                >
                  <label htmlFor="ai-widget-input" className="sr-only">
                    Tulis pertanyaan untuk AI Assistant
                  </label>
                  <Textarea
                    id="ai-widget-input"
                    ref={inputRef}
                    value={input}
                    onChange={(event) => {
                      setInput(event.target.value);
                      if (inputError) setInputError(null);
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={quotaLeft <= 0 ? "Kuota habis." : "Tulis pertanyaan atau perintah..."}
                    rows={1}
                    disabled={Boolean(streaming) || quotaLeft <= 0}
                    aria-invalid={inputError ? true : undefined}
                    aria-describedby="ai-widget-input-hint"
                    className="max-h-28 min-h-11 flex-1 resize-none rounded-xl border-line bg-surface-2 px-3 py-2.5 text-base text-ink sm:text-sm"
                  />
                  {streaming ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="size-11 shrink-0 rounded-xl border-line"
                      aria-label="Hentikan jawaban"
                      onClick={() => abortRef.current?.abort()}
                    >
                      <Square className="size-4" aria-hidden="true" />
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      size="icon"
                      className="size-11 shrink-0 rounded-xl"
                      aria-label="Kirim pertanyaan"
                      disabled={!input.trim() || quotaLeft <= 0}
                    >
                      <Send className="size-4" aria-hidden="true" />
                    </Button>
                  )}
                </form>
                <p
                  id="ai-widget-input-hint"
                  className={cn(
                    "text-xs",
                    inputError || input.length > AI_MAX_INPUT ? "text-danger" : "text-muted-foreground",
                  )}
                >
                  {inputError ??
                    (quotaLeft <= 0
                      ? `Kuota ${AI_DAILY_QUOTA} habis. Reset tengah malam WIB.`
                      : "Bisa tanya angka atau perintah, mis. \"catat pengeluaran 25rb makan siang\". Data pribadi tidak dikirim ke model.")}
                </p>
              </div>
            </>
          )}
        </section>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null);
        }}
        title="Hapus percakapan?"
        description={
          deleteTarget
            ? `"${deleteTarget.title}" dan ${deleteTarget.messages.length} pesan akan dihapus.`
            : ""
        }
        confirmLabel="Hapus"
        onConfirm={() => {
          if (deleteTarget) void handleDelete(deleteTarget);
        }}
      />
    </>
  );
}

function MessageBubble({ message, streaming = false }: { message: AiMessage; streaming?: boolean }) {
  const isUser = message.role === "user";
  const content = isUser ? message.content : cleanAssistantText(message.content);
  return (
    <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[92%] space-y-1.5 rounded-2xl border px-3 py-2.5 text-sm",
          isUser ? "border-line bg-surface-2 text-ink" : "border-line bg-bg text-ink",
        )}
      >
        <p className="whitespace-pre-wrap break-words leading-relaxed">
          {content}
          {streaming ? (
            <span
              className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-primary align-middle"
              aria-hidden="true"
            />
          ) : null}
        </p>
        {!isUser ? (
          <p className="text-xs text-muted-foreground">
            {streaming ? "Menyusun..." : formatDateTimeID(message.created_at)}
          </p>
        ) : null}
      </div>
    </div>
  );
}
