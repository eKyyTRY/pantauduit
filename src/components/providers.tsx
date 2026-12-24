"use client";

import { useEffect, type ReactNode } from "react";
import { CircleCheck, Info, Loader2, OctagonX, TriangleAlert } from "lucide-react";
import { StoreProvider, useStore } from "@/lib/store";
import { setDisplayPreferences } from "@/lib/format";
import { languageOption } from "@/lib/validation";
import { Toaster } from "@/components/ui/sonner";

function PwaServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // Service worker hanya untuk build produksi. Di mode dev, cache chunk bisa
    // membuat browser memuat modul lama setelah file berubah.
    if (process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker.getRegistrations().then((registrations) => {
        for (const registration of registrations) {
          void registration.unregister();
        }
      });
      if ("caches" in window) {
        void window.caches.keys().then((keys) => {
          for (const key of keys) {
            void window.caches.delete(key);
          }
        });
      }
      return;
    }
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => undefined);
  }, []);
  return null;
}

function TelegramMiniAppRedirect() {
  useEffect(() => {
    const { pathname, search, hash } = window.location;
    if (pathname === "/telegram-app") return;
    if (!hash.includes("tgWebAppData")) return;
    window.location.replace(`/telegram-app${search}${hash}`);
  }, []);
  return null;
}

function DisplayPreferencesSync({ children }: { children: ReactNode }) {
  const { store } = useStore();
  setDisplayPreferences({ locale: store.profile.locale, currency: store.profile.currency });
  useEffect(() => {
    const option = languageOption(store.profile.locale);
    document.documentElement.lang = store.profile.locale;
    document.documentElement.dir = option.dir;
  }, [store.profile.locale]);
  return <>{children}</>;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <StoreProvider>
      <DisplayPreferencesSync>
        <TelegramMiniAppRedirect />
        <PwaServiceWorker />
        {children}
      <Toaster
        theme="dark"
        position="top-center"
        offset={{ top: 80 }}
        mobileOffset={{ top: 72, left: 12, right: 12 }}
        duration={4200}
        closeButton
        richColors={false}
        style={{ "--width": "min(420px, calc(100vw - 1.5rem))" } as React.CSSProperties}
        icons={{
          success: (
            <span className="flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_6px_16px_-6px_var(--primary)]">
              <CircleCheck className="size-4" strokeWidth={2.5} />
            </span>
          ),
          error: (
            <span className="flex size-7 items-center justify-center rounded-full bg-danger text-white shadow-[0_6px_16px_-6px_var(--danger)]">
              <OctagonX className="size-4" strokeWidth={2.5} />
            </span>
          ),
          warning: (
            <span className="flex size-7 items-center justify-center rounded-full bg-warning text-[#1b1300]">
              <TriangleAlert className="size-4" strokeWidth={2.5} />
            </span>
          ),
          info: (
            <span className="flex size-7 items-center justify-center rounded-full bg-brand-blue/15 text-brand-blue">
              <Info className="size-4" strokeWidth={2.5} />
            </span>
          ),
          loading: (
            <span className="flex size-7 items-center justify-center rounded-full bg-surface text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
            </span>
          ),
        }}
        toastOptions={{
          classNames: {
            toast:
              "cn-toast !flex !min-w-0 !items-start !gap-3 !rounded-2xl !border !border-line/80 !bg-surface-2/95 !py-3 !pl-3.5 !pr-10 !text-ink !shadow-[0_22px_55px_-18px_rgba(0,0,0,0.8)] !backdrop-blur-xl sm:!py-3.5 sm:!pl-4",
            content: "!min-w-0 !flex-1 !gap-1 !max-h-[min(52vh,260px)] !overflow-y-auto !overscroll-contain !pr-0.5 [scrollbar-width:thin]",
            title: "!min-w-0 !whitespace-pre-wrap !break-words !text-sm !font-medium !leading-snug",
            description: "!min-w-0 !whitespace-pre-wrap !break-words !text-xs !leading-relaxed !text-muted-foreground",
            icon: "!m-0 !mt-0.5 !flex !shrink-0 !items-center !justify-center",
            closeButton:
              "!left-auto !right-2.5 !top-1/2 !-translate-y-1/2 !transform-none !size-7 !rounded-lg !border !border-line/80 !bg-surface !text-muted-foreground !shadow-none transition-colors hover:!bg-surface-2 hover:!text-ink",
            success: "!border-primary/25",
            error: "!border-danger/30",
            warning: "!border-warning/30",
            info: "!border-brand-blue/25",
            actionButton: "!rounded-lg !bg-primary !text-primary-foreground",
            cancelButton: "!rounded-lg !border !border-line !bg-surface !text-ink",
          },
        }}
      />
      </DisplayPreferencesSync>
    </StoreProvider>
  );
}
