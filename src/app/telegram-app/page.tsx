"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw, Send } from "lucide-react";
import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { useStore } from "@/lib/store";

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData?: string;
        ready?: () => void;
        expand?: () => void;
      };
    };
  }
}

function initDataFromLocation(): string {
  const raw = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : window.location.hash;
  if (!raw) return "";
  return new URLSearchParams(raw).get("tgWebAppData") ?? "";
}

function loadTelegramWebAppScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.Telegram?.WebApp) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>('script[data-telegram-web-app="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("script")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-web-app.js";
    script.async = true;
    script.dataset.telegramWebApp = "1";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("script"));
    document.head.appendChild(script);
  });
}

export default function TelegramAppPage() {
  const { session, authReady } = useStore();
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("Menyiapkan sesi Telegram...");
  const startedRef = useRef(false);

  useEffect(() => {
    if (!authReady) return;
    if (session) {
      window.location.replace("/dashboard");
      return;
    }
    if (startedRef.current) return;
    startedRef.current = true;
    void (async () => {
      const webApp = window.Telegram?.WebApp;
      let initData = webApp?.initData || initDataFromLocation();
      if (webApp) {
        webApp.ready?.();
        webApp.expand?.();
      } else {
        void loadTelegramWebAppScript()
          .then(() => {
            const loaded = window.Telegram?.WebApp;
            loaded?.ready?.();
            loaded?.expand?.();
          })
          .catch(() => undefined);
      }
      if (!initData) {
        try {
          await loadTelegramWebAppScript();
        } catch {
          setReady(true);
          setMessage("Skrip Telegram gagal dimuat. Periksa koneksi lalu coba lagi.");
          return;
        }
        const loaded = window.Telegram?.WebApp;
        loaded?.ready?.();
        loaded?.expand?.();
        initData = loaded?.initData || initDataFromLocation();
      }
      if (!initData) {
        setReady(true);
        setMessage("Buka halaman ini dari tombol Dashboard di bot Telegram.");
        return;
      }
      try {
        const response = await fetch("/api/telegram/webapp-auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ initData }),
        });
        const data = (await response.json().catch(() => null)) as {
          ok?: unknown;
          next?: unknown;
          error?: unknown;
        } | null;
        if (response.ok && data?.ok) {
          window.location.replace(typeof data.next === "string" ? data.next : "/dashboard");
          return;
        }
        setReady(true);
        setMessage(
          typeof data?.error === "string" && data.error.trim()
            ? data.error.trim()
            : "Gagal membuka sesi. Coba lagi atau masuk dengan email.",
        );
      } catch {
        setReady(true);
        setMessage("Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.");
      }
    })();
  }, [authReady, session]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-10 text-ink">
      <div className="card-panel w-full max-w-sm space-y-5 p-6 text-center">
        <div className="flex items-center justify-center gap-2.5">
          <LogoMark className="size-9" />
          <span className="text-lg font-extrabold tracking-tight">
            Pantau<span className="text-primary">Duit</span>
          </span>
        </div>

        {!ready ? (
          <div className="space-y-2" role="status" aria-live="polite">
            <Loader2 className="mx-auto size-5 animate-spin text-primary" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">{message}</p>
          </div>
        ) : (
          <div className="space-y-4">
            <span className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <Send className="size-5" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h1 className="text-base font-semibold text-ink">Masuk lewat Telegram</h1>
              <p className="text-sm leading-relaxed text-muted-foreground">{message}</p>
            </div>
            <div className="flex flex-col gap-2">
              <Link
                href="/login"
                className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                Masuk dengan email
              </Link>
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-xl border-line"
                onClick={() => window.location.reload()}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                Coba lagi
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
