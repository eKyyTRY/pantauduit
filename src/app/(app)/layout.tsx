import type { ReactNode } from "react";
import { AppShell } from "@/components/app/app-shell";
import { TransactionDialogProvider } from "@/components/app/transaction-dialog";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <TransactionDialogProvider>
      <AppShell>{children}</AppShell>
    </TransactionDialogProvider>
  );
}
