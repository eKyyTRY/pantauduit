"use client";

import { useEffect, useRef, useState } from "react";
import { hcaptchaSiteKey } from "@/lib/hcaptcha";

interface HcaptchaApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: "light" | "dark" | "contrast";
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ) => string;
  remove?: (widgetId: string) => void;
}

declare global {
  interface Window {
    hcaptcha?: HcaptchaApi;
  }
}

const SCRIPT_ID = "pantauduit-hcaptcha";
const SCRIPT_SRC = "https://js.hcaptcha.com/1/api.js?render=explicit&hl=id";

function loadHcaptchaScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.hcaptcha?.render) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    const timer = window.setTimeout(() => reject(new Error("hCaptcha timeout.")), 10_000);
    const finish = () => {
      window.clearTimeout(timer);
      resolve();
    };
    const fail = () => {
      window.clearTimeout(timer);
      reject(new Error("Gagal memuat hCaptcha."));
    };
    if (existing) {
      if (window.hcaptcha?.render) {
        finish();
        return;
      }
      existing.addEventListener("load", finish, { once: true });
      existing.addEventListener("error", fail, { once: true });
      return;
    }
    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = finish;
    script.onerror = fail;
    document.head.appendChild(script);
  });
}

/**
 * Widget hCaptcha eksplisit. Ganti `key` dari parent untuk mereset widget
 * setelah token dipakai atau gagal.
 */
export function HCaptchaWidget({ onToken }: { onToken: (token: string | null) => void }) {
  const siteKey = hcaptchaSiteKey();
  const containerRef = useRef<HTMLDivElement>(null);
  const handlerRef = useRef(onToken);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    handlerRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;
    let widgetId: string | null = null;

    void loadHcaptchaScript()
      .then(() => {
        if (cancelled) return;
        const container = containerRef.current;
        const api = window.hcaptcha;
        if (!container || !api?.render) {
          setFailed(true);
          return;
        }
        container.replaceChildren();
        widgetId = api.render(container, {
          sitekey: siteKey,
          theme: "dark",
          callback: (token) => handlerRef.current(token),
          "expired-callback": () => handlerRef.current(null),
          "error-callback": () => {
            handlerRef.current(null);
            setFailed(true);
          },
        });
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      if (widgetId && window.hcaptcha?.remove) {
        try {
          window.hcaptcha.remove(widgetId);
        } catch {
          // Widget mungkin sudah dilepas oleh hCaptcha.
        }
      }
    };
  }, [siteKey]);

  if (!siteKey) return null;

  return (
    <div className="space-y-1.5">
      <div
        className={
          ready
            ? "mx-auto w-fit rounded-lg border border-line bg-surface-2 p-0.5"
            : "flex min-h-[78px] items-center justify-center"
        }
      >
        <div className="relative">
          <div ref={containerRef} className="flex justify-center" />
          {ready ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[4px]"
              style={{ boxShadow: "inset 0 0 0 2px var(--surface-2)" }}
            />
          ) : null}
        </div>
      </div>
      {!ready && !failed ? (
        <p className="text-center text-xs text-muted-foreground">Memuat verifikasi keamanan...</p>
      ) : null}
      {failed ? (
        <p className="text-center text-xs text-danger">
          Verifikasi keamanan gagal dimuat. Muat ulang halaman lalu coba lagi.
        </p>
      ) : null}
    </div>
  );
}
