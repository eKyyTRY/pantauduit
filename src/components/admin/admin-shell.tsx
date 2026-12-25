"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bell,
  CreditCard,
  Crown,
  LayoutDashboard,
  ListChecks,
  ShieldCheck,
  Tag,
  Users,
  type LucideIcon,
} from "lucide-react";
import { LogoMark, LogoWordmark } from "@/components/logo";
import { ADMIN_PANEL_PATH } from "@/lib/admin/path";
import { cn } from "@/lib/utils";

interface AdminNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}

const ADMIN_NAV: AdminNavItem[] = [
  { href: ADMIN_PANEL_PATH, label: "Ringkasan", icon: LayoutDashboard, exact: true },
  { href: `${ADMIN_PANEL_PATH}/users`, label: "Pengguna", icon: Users },
  { href: `${ADMIN_PANEL_PATH}/subscriptions`, label: "Langganan", icon: Crown },
  { href: `${ADMIN_PANEL_PATH}/payments`, label: "Pembayaran", icon: CreditCard },
  { href: `${ADMIN_PANEL_PATH}/vouchers`, label: "Voucher", icon: Tag },
  { href: `${ADMIN_PANEL_PATH}/notifications`, label: "Notifikasi", icon: Bell },
  { href: `${ADMIN_PANEL_PATH}/reports`, label: "Laporan", icon: BarChart3 },
  { href: `${ADMIN_PANEL_PATH}/monitoring`, label: "Monitor", icon: Activity },
  { href: `${ADMIN_PANEL_PATH}/security`, label: "Keamanan", icon: ShieldCheck },
  { href: `${ADMIN_PANEL_PATH}/audit`, label: "Audit Log", icon: ListChecks },
];

function isActive(pathname: string, item: AdminNavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function Brand() {
  return (
    <Link href={ADMIN_PANEL_PATH} className="flex min-w-0 items-center gap-2.5">
      <LogoMark className="size-8" />
      <span className="flex min-w-0 items-baseline gap-1.5">
        <LogoWordmark className="truncate text-base" />
        <span className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-xs font-semibold text-muted-foreground">
          Panel
        </span>
      </span>
    </Link>
  );
}

export function AdminShell({
  adminEmail,
  role,
  canManage,
  children,
}: {
  adminEmail: string;
  role: "super_admin" | "support";
  canManage: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="min-h-dvh bg-bg text-ink lg:flex">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface/70 p-4 lg:flex">
        <div className="px-1 py-1">
          <Brand />
        </div>
        <nav aria-label="Navigasi admin" className="mt-6 flex flex-1 flex-col gap-1">
          {ADMIN_NAV.map((item) => {
            const active = isActive(pathname, item);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-surface-2 hover:text-ink",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="mt-4 space-y-2 border-t border-line pt-4">
          <p className="truncate px-1 text-xs text-muted-foreground" title={adminEmail}>
            {adminEmail}
          </p>
          <div className="flex flex-wrap gap-1.5 px-1">
            <span className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-xs font-semibold text-muted-foreground">
              {role === "super_admin" ? "Super admin" : "Support"}
            </span>
            {!canManage ? (
              <span className="rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-xs font-semibold text-warning">
                Baca saja
              </span>
            ) : null}
          </div>
          <Link
            href="/dashboard"
            className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
            Kembali ke aplikasi
          </Link>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-line bg-bg/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <Brand />
            <Link
              href="/dashboard"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-2 text-xs font-medium text-muted-foreground"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Aplikasi
            </Link>
          </div>
          <nav aria-label="Navigasi admin" className="mt-2 flex gap-1 overflow-x-auto pb-0.5">
            {ADMIN_NAV.map((item) => {
              const active = isActive(pathname, item);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors",
                    active
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:bg-surface-2 hover:text-ink",
                  )}
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
