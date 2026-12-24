"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useStore, type QuoteUpdate } from "./store";
import type { GoldQuote } from "./types";

const MIN_FETCH_GAP_MS = 60 * 1000;
const DEFAULT_REFRESH_COOLDOWN_SECONDS = 120;
let lastFetchAt = 0;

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
 * ambil sekali saat halaman dibuka (throttle 60 detik antar halaman), tanpa polling otomatis.
 * Pembaruan harga hanya lewat tombol refresh manual ber-cooldown 120 detik.
 */
export function useLiveMarket(symbols: string[], enabled = true): LiveMarketState {
  const { applyQuotes, applyGoldQuote } = useStore();
  const symbolsKey = Array.from(new Set(symbols.map((symbol) => symbol.trim().toUpperCase()).filter(Boolean))).join(",");
  const [syncing, setSyncing] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [source, setSource] = useState<"mock" | "provider" | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const inflightRef = useRef(false);
  const lastSymbolsRef = useRef<Set<string>>(new Set());

  const fetchQuotes = useCallback(
    async (force: boolean) => {
      if (inflightRef.current) return;
      const currentSymbols = symbolsKey ? symbolsKey.split(",").filter(Boolean) : [];
      const hasNewSymbol = currentSymbols.some((symbol) => !lastSymbolsRef.current.has(symbol));
      if (!force && !hasNewSymbol && Date.now() - lastFetchAt < MIN_FETCH_GAP_MS) return;
      inflightRef.current = true;
      lastFetchAt = Date.now();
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
        lastSymbolsRef.current = new Set(currentSymbols);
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
    const initial = window.setTimeout(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      void fetchQuotes(false);
    }, 0);
    return () => window.clearTimeout(initial);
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
        }),
      });
      const payload = (await response.json().catch(() => null)) as RefreshResponse | null;
      if (!response.ok) {
        if (response.status === 429) {
          const retry = payload?.retryAfter ?? DEFAULT_REFRESH_COOLDOWN_SECONDS;
          setCooldownUntil(Date.now() + retry * 1000);
          setCooldownLeft(retry);
        }
        return { ok: false, error: payload?.error ?? "Gagal memperbarui harga." };
      }
      const quotes = payload?.quotes ?? [];
      if (quotes.length > 0) applyQuotes(quotes);
      if (payload?.gold) applyGoldQuote(payload.gold);
      const cooldown = payload?.cooldown_seconds ?? DEFAULT_REFRESH_COOLDOWN_SECONDS;
      setCooldownUntil(Date.now() + cooldown * 1000);
      setCooldownLeft(cooldown);
      setSource(payload?.source ?? null);
      setLastError(null);
      lastFetchAt = Date.now();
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
  }, [symbolsKey, cooldownLeft, applyQuotes, applyGoldQuote]);

  return { syncing, lastError, lastSyncedAt, source, cooldownLeft, refresh };
}
