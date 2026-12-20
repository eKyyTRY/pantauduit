"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useStore, type QuoteUpdate } from "./store";
import type { GoldQuote } from "./types";

const POLL_INTERVAL_MS = 30_000;

interface QuotesResponse {
  quotes?: QuoteUpdate[];
  gold?: GoldQuote | null;
  source?: "mock" | "provider";
  errors?: string[];
}

interface RefreshResponse extends QuotesResponse {
  error?: string;
  retryAfter?: number;
  cooldown_seconds?: number;
}

export interface ManualRefreshOutcome {
  ok: boolean;
  error?: string;
  source?: "mock" | "provider";
  count?: number;
}

export interface LiveMarketState {
  syncing: boolean;
  lastError: string | null;
  lastSyncedAt: string | null;
  source: "mock" | "provider" | null;
  cooldownLeft: number;
  refresh: () => Promise<ManualRefreshOutcome>;
}

/**
 * Sinkronisasi harga saham dan emas dari API server:
 * polling otomatis tiap 30 detik saat tab terlihat, plus refresh manual ber-cooldown 60 detik.
 */
export function useLiveMarket(symbols: string[], enabled = true): LiveMarketState {
  const { store, applyQuotes, applyGoldQuote } = useStore();
  const symbolsKey = Array.from(new Set(symbols.map((symbol) => symbol.trim().toUpperCase()).filter(Boolean))).join(",");
  const [syncing, setSyncing] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [source, setSource] = useState<"mock" | "provider" | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const inflightRef = useRef(false);
  const userId = store.profile.id;

  const fetchQuotes = useCallback(
    async (force: boolean) => {
      if (inflightRef.current) return;
      inflightRef.current = true;
      setSyncing(true);
      try {
        const params = new URLSearchParams();
        if (symbolsKey) params.set("symbols", symbolsKey);
        params.set("gold", "1");
        if (force) params.set("force", "1");
        const response = await fetch(`/api/market/quotes?${params.toString()}`, { cache: "no-store" });
        if (!response.ok) throw new Error("Gagal memuat harga pasar.");
        const payload = (await response.json()) as QuotesResponse;
        if (payload.quotes && payload.quotes.length > 0) applyQuotes(payload.quotes);
        if (payload.gold) applyGoldQuote(payload.gold);
        setSource(payload.source ?? null);
        const noData = (!payload.quotes || payload.quotes.length === 0) && !payload.gold;
        setLastError(noData && payload.errors && payload.errors.length > 0 ? "Harga pasar sedang tidak tersedia dari penyedia." : null);
        setLastSyncedAt(new Date().toISOString());
      } catch {
        setLastError("Tidak dapat memuat harga pasar. Menampilkan data terakhir.");
      } finally {
        inflightRef.current = false;
        setSyncing(false);
      }
    },
    [symbolsKey, applyQuotes, applyGoldQuote],
  );

  useEffect(() => {
    if (!enabled) return;
    const run = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      void fetchQuotes(false);
    };
    const initial = window.setTimeout(run, 0);
    const timer = window.setInterval(run, POLL_INTERVAL_MS);
    const onVisibility = () => {
      if (!document.hidden) run();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", run);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", run);
    };
  }, [enabled, fetchQuotes]);

  useEffect(() => {
    if (cooldownUntil === 0) return;
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownLeft(left);
      if (left === 0) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  const refresh = useCallback(async (): Promise<ManualRefreshOutcome> => {
    if (inflightRef.current) return { ok: false, error: "Pembaruan harga sedang berjalan." };
    if (cooldownLeft > 0) return { ok: false, error: `Tunggu ${cooldownLeft} detik sebelum refresh harga lagi.` };
    inflightRef.current = true;
    setSyncing(true);
    try {
      const response = await fetch("/api/market/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbols: symbolsKey ? symbolsKey.split(",") : [],
          userId,
        }),
      });
      const payload = (await response.json().catch(() => null)) as RefreshResponse | null;
      if (!response.ok) {
        if (response.status === 429) {
          const retry = payload?.retryAfter ?? 60;
          setCooldownUntil(Date.now() + retry * 1000);
          setCooldownLeft(retry);
        }
        return { ok: false, error: payload?.error ?? "Gagal memperbarui harga." };
      }
      const quotes = payload?.quotes ?? [];
      if (quotes.length > 0) applyQuotes(quotes);
      if (payload?.gold) applyGoldQuote(payload.gold);
      const cooldown = payload?.cooldown_seconds ?? 60;
      setCooldownUntil(Date.now() + cooldown * 1000);
      setCooldownLeft(cooldown);
      setSource(payload?.source ?? null);
      setLastError(null);
      setLastSyncedAt(new Date().toISOString());
      return {
        ok: true,
        source: payload?.source,
        count: quotes.length + (payload?.gold ? 1 : 0),
      };
    } catch {
      return { ok: false, error: "Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi." };
    } finally {
      inflightRef.current = false;
      setSyncing(false);
    }
  }, [symbolsKey, cooldownLeft, userId, applyQuotes, applyGoldQuote]);

  return { syncing, lastError, lastSyncedAt, source, cooldownLeft, refresh };
}
