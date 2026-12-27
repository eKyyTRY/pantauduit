"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { GOOGLE_AUTH_ENABLED } from "@/lib/auth-flags";

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdConfiguration {
  client_id: string;
  callback: (response: GoogleCredentialResponse) => void;
  ux_mode?: "popup" | "redirect";
  auto_select?: boolean;
  cancel_on_tap_outside?: boolean;
  context?: "signin" | "signup" | "use";
}

interface GoogleButtonOptions {
  type?: "standard" | "icon";
  theme?: "outline" | "filled_blue" | "filled_black";
  size?: "large" | "medium" | "small";
  text?: "signin_with" | "signup_with" | "continue_with" | "signin";
  shape?: "rectangular" | "pill" | "circle" | "square";
  logo_alignment?: "left" | "center";
  width?: number;
}

interface GoogleAccountsId {
  initialize: (config: GoogleIdConfiguration) => void;
  renderButton: (parent: HTMLElement, options: GoogleButtonOptions) => void;
}

interface GoogleGlobal {
  accounts?: {
    id?: GoogleAccountsId;
  };
}

declare global {
  interface Window {
    google?: GoogleGlobal;
  }
}

const GIS_SCRIPT_ID = "pantauduit-google-gis";
const GIS_SCRIPT_SRC = "https://accounts.google.com/gsi/client?hl=id";

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.google?.accounts?.id) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.getElementById(GIS_SCRIPT_ID) as HTMLScriptElement | null;
    const timer = window.setTimeout(() => reject(new Error("Google Identity Services timeout.")), 10_000);
    const finish = () => {
      window.clearTimeout(timer);
      resolve();
    };
    const fail = () => {
      window.clearTimeout(timer);
      reject(new Error("Gagal memuat Google Identity Services."));
    };
    if (existing) {
      existing.addEventListener("load", finish, { once: true });
      existing.addEventListener("error", fail, { once: true });
      return;
    }
    const script = document.createElement("script");
    script.id = GIS_SCRIPT_ID;
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = finish;
    script.onerror = fail;
    document.head.appendChild(script);
  });
}

function GoogleLogo() {
  return (
    <svg className="size-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.02c-1.08.72-2.45 1.16-4.05 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.12A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.27a7.2 7.2 0 0 1 0-4.54V6.61H1.29a12 12 0 0 0 0 10.78l3.98-3.12Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l3.98 3.12C6.22 6.88 8.87 4.77 12 4.77Z"
      />
    </svg>
  );
}

const buttonClass =
  "inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-surface-2 px-4 text-sm font-semibold text-ink transition-colors hover:border-primary/50 hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-60";

export function GoogleAuthButton({
  label,
  loading,
  disabled,
  onClick,
  onCredential,
}: {
  label: string;
  loading?: boolean;
  disabled?: boolean;
  onClick: () => void;
  onCredential?: (credential: string) => void | Promise<void>;
}) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? "";
  const enabled = GOOGLE_AUTH_ENABLED;
  const useGis = Boolean(enabled && clientId && onCredential);
  const containerRef = useRef<HTMLDivElement>(null);
  const handlerRef = useRef(onCredential);
  const [gisReady, setGisReady] = useState(false);
  const [gisFailed, setGisFailed] = useState(false);
  const isSignup = label.toLowerCase().includes("daftar");

  useEffect(() => {
    handlerRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!enabled || !useGis) return;
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    let resizeTimer = 0;

    const renderButton = (idApi: GoogleAccountsId, container: HTMLElement) => {
      if (cancelled) return;
      const width = Math.max(200, Math.min(400, Math.round(container.clientWidth || 320)));
      container.replaceChildren();
      idApi.renderButton(container, {
        type: "standard",
        theme: "filled_black",
        size: "large",
        text: isSignup ? "signup_with" : "continue_with",
        shape: "rectangular",
        logo_alignment: "center",
        width,
      });
    };

    void loadGoogleIdentityScript()
      .then(() => {
        if (cancelled) return;
        const container = containerRef.current;
        const idApi = window.google?.accounts?.id;
        if (!container || !idApi) {
          setGisFailed(true);
          return;
        }
        idApi.initialize({
          client_id: clientId,
          callback: (response) => {
            if (response.credential) void handlerRef.current?.(response.credential);
          },
          ux_mode: "popup",
          auto_select: false,
          cancel_on_tap_outside: true,
          context: isSignup ? "signup" : "signin",
        });
        renderButton(idApi, container);
        setGisReady(true);
        if (typeof ResizeObserver !== "undefined") {
          let lastWidth = container.clientWidth;
          observer = new ResizeObserver(() => {
            const current = containerRef.current;
            if (!current) return;
            const nextWidth = current.clientWidth;
            if (Math.abs(nextWidth - lastWidth) < 8) return;
            lastWidth = nextWidth;
            window.clearTimeout(resizeTimer);
            resizeTimer = window.setTimeout(() => {
              if (containerRef.current && window.google?.accounts?.id) {
                renderButton(window.google.accounts.id, containerRef.current);
              }
            }, 120);
          });
          observer.observe(container);
        }
      })
      .catch(() => {
        if (!cancelled) setGisFailed(true);
      });

    return () => {
      cancelled = true;
      observer?.disconnect();
      window.clearTimeout(resizeTimer);
    };
  }, [clientId, enabled, isSignup, useGis]);

  if (!enabled) return null;

  if (useGis && !gisFailed) {
    return (
      <div className={disabled ? "pointer-events-none opacity-60" : undefined}>
        <div className="group relative rounded-xl focus-within:ring-2 focus-within:ring-primary/60 focus-within:ring-offset-2 focus-within:ring-offset-bg">
          <div
            ref={containerRef}
            aria-label={label}
            className={`google-gis-overlay absolute inset-0 overflow-hidden rounded-xl ${
              loading || disabled ? "pointer-events-none" : ""
            }`}
          />
          {loading ? (
            <button type="button" disabled className={`${buttonClass} relative z-10`}>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Menghubungkan...
            </button>
          ) : (
            <div
              aria-hidden="true"
              className={`${buttonClass} pointer-events-none relative z-10 group-hover:border-primary/50 group-hover:bg-surface-3`}
            >
              <GoogleLogo />
              {label}
            </div>
          )}
          {!gisReady ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center gap-2 rounded-xl border border-line bg-surface-2 text-sm font-semibold text-muted-foreground"
            >
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Memuat Google...
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <button type="button" onClick={onClick} disabled={disabled || loading} className={buttonClass}>
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <GoogleLogo />}
      {loading ? "Menghubungkan..." : label}
    </button>
  );
}
