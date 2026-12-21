"use client";

import { useEffect, type ReactNode } from "react";
import { StoreProvider } from "@/lib/store";
import { Toaster } from "@/components/ui/sonner";

function TelegramMiniAppRedirect() {
  useEffect(() => {
    const { pathname, search, hash } = window.location;
    if (pathname === "/telegram-app") return;
    if (!hash.includes("tgWebAppData")) return;
    window.location.replace(`/telegram-app${search}${hash}`);
  }, []);
  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <StoreProvider>
      <TelegramMiniAppRedirect />
      {children}
      <Toaster
        theme="dark"
        position="top-center"
        offset={{ top: 80 }}
        mobileOffset={{ top: 72, left: 12, right: 12 }}
        duration={2600}
        richColors={false}
        toastOptions={{
          classNames: {
            toast: "cn-toast !border !border-line !bg-surface-2 !text-ink !shadow-[0_18px_45px_-12px_rgba(0,0,0,0.65)]",
          },
        }}
      />
    </StoreProvider>
  );
}
