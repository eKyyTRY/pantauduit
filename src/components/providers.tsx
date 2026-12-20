"use client";

import type { ReactNode } from "react";
import { StoreProvider } from "@/lib/store";
import { Toaster } from "@/components/ui/sonner";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <StoreProvider>
      {children}
      <Toaster theme="dark" position="top-right" richColors={false} />
    </StoreProvider>
  );
}
