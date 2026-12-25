"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Bell,
  ChartColumn,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Info,
  Eye,
  EyeOff,
  FileText,
  Gem,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Target,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  User,
  Users,
  Wallet,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconBadge } from "@/components/controls";
import { EmptyState } from "@/components/states";
import { Money } from "@/components/money";
import { DynamicIcon } from "@/components/icons";
import { LogoMark } from "@/components/logo";
import { useTransactionDialog } from "@/components/app/transaction-dialog";
import { AiChatWidget } from "@/components/app/ai-chat-widget";
import { useStore } from "@/lib/store";
import { ADMIN_API_BASE, ADMIN_PANEL_PATH } from "@/lib/admin/path";
import {
  getNotificationsAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/actions/notifications";
import { needsEmailVerification } from "@/lib/supabase/auth";
import { getAlerts, getCategoryName } from "@/lib/finance";
import { currentYearMonth, formatDateID, formatDateTimeID, formatMonthYear, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import type { TransactionType } from "@/lib/types";

export interface NavItem {
  href: string;
  label: string;
  short?: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/transactions", label: "Transaksi", icon: ArrowLeftRight },
  { href: "/statistics", label: "Statistik", icon: ChartColumn },
  { href: "/wallets", label: "Dompet", icon: Wallet },
  { href: "/assets", label: "Aset", icon: Gem },
  { href: "/investments", label: "Investasi", icon: TrendingUp },
  { href: "/saving-goals", label: "Target Tabungan", short: "Target", icon: Target },
  { href: "/reports", label: "Laporan", icon: FileText },
  { href: "/shared", label: "Ruang Bersama", short: "Bersama", icon: Users },
  { href: "/settings", label: "Pengaturan", icon: Settings },
];

const QUICK_ACTIONS: Array<{
  type: TransactionType;
  label: string;
  hint: string;
  icon: LucideIcon;
  tile: string;
  hover: string;
}> = [
  {
    type: "income",
    label: "Pemasukan",
    hint: "Uang masuk",
    icon: TrendingUp,
    tile: "bg-primary/15 text-primary ring-primary/25",
    hover: "hover:border-primary/35 hover:bg-primary/[0.06]",
  },
  {
    type: "expense",
    label: "Pengeluaran",
    hint: "Uang keluar",
    icon: TrendingDown,
    tile: "bg-danger/15 text-danger ring-danger/25",
    hover: "hover:border-danger/35 hover:bg-danger/[0.06]",
  },
  {
    type: "transfer",
    label: "Transfer",
    hint: "Pindah dompet",
    icon: ArrowLeftRight,
    tile: "bg-brand-blue/15 text-brand-blue ring-brand-blue/25",
    hover: "hover:border-brand-blue/35 hover:bg-brand-blue/[0.06]",
  },
];

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

const SIDEBAR_KEY = "catatduit-sidebar-collapsed";
const SIDEBAR_EVENT = "catatduit-sidebar";

function subscribeSidebar(callback: () => void): () => void {
  window.addEventListener(SIDEBAR_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(SIDEBAR_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getSidebarCollapsed(): boolean {
  return window.localStorage.getItem(SIDEBAR_KEY) !== "0";
}

function getSidebarServerSnapshot(): boolean {
  return true;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CD";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function HeaderAvatar({ src, fallback }: { src: string; fallback: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{fallback}</>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      loading="eager"
      decoding="async"
      fetchPriority="high"
      onError={() => setFailed(true)}
      className="size-full object-cover"
    />
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const {
    store,
    ready,
    session,
    authReady,
    authMode,
    logout,
    period,
    shiftPeriod,
    setPeriod,
    togglePrivacy,
    storeError,
    reloadStore,
    plan,
    entitlements,
  } = useStore();
  const { openTransactionDialog } = useTransactionDialog();
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useI18n();

  const sidebarCollapsed = useSyncExternalStore(subscribeSidebar, getSidebarCollapsed, getSidebarServerSnapshot);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [seenAlertIds, setSeenAlertIds] = useState<string[]>([]);
  const [moreOpen, setMoreOpen] = useState(false);
  const [online, setOnline] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [mobileQuickOpen, setMobileQuickOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminNotifications, setAdminNotifications] = useState<
    Array<{
      id: string;
      title: string;
      body: string;
      severity: "info" | "success" | "warning";
      href: string | null;
      createdAt: string;
      read: boolean;
    }>
  >([]);

  useEffect(() => {
    if (!authReady || !session) return;
    let cancelled = false;
    fetch(`${ADMIN_API_BASE}/me`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { isAdmin?: boolean } | null) => {
        if (!cancelled && data?.isAdmin) setIsAdmin(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authReady, session]);

  useEffect(() => {
    if (!authReady || !session || authMode !== "supabase") return;
    let cancelled = false;
    getNotificationsAction()
      .then((result) => {
        if (!cancelled && result.ok) setAdminNotifications(result.notifications);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authReady, session, authMode]);

  useEffect(() => {
    if (!authReady) return;
    if (!session) router.replace("/login");
  }, [authReady, session, router]);

  useEffect(() => {
    if (!ready || !session) return;
    if (!store.profile.onboarding_completed) {
      router.replace("/onboarding");
      return;
    }
    if (needsEmailVerification(authMode, store.profile.email_verified_at)) router.replace("/verify-email");
  }, [ready, authMode, session, store.profile.onboarding_completed, store.profile.email_verified_at, router]);

  useEffect(() => {
    if (!fabOpen && !mobileQuickOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setFabOpen(false);
      setMobileQuickOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fabOpen, mobileQuickOpen]);

  useEffect(() => {
    const update = () => setOnline(window.navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      setSearchOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const alerts = useMemo(() => getAlerts(store), [store]);
  const alertsStorageKey = `catatduit-alerts-seen:${session?.email ?? "anon"}:${todayISO()}`;
  const unreadAlerts = useMemo(
    () => alerts.filter((alert) => !seenAlertIds.includes(alert.id)),
    [alerts, seenAlertIds],
  );
  const unreadAdminNotifications = useMemo(
    () => adminNotifications.filter((item) => !item.read),
    [adminNotifications],
  );
  const unreadTotal = unreadAlerts.length + unreadAdminNotifications.length;
  const hideBalances = store.profile.hide_balances;
  const activeItem = NAV_ITEMS.find((item) => isActivePath(pathname, item.href));

  useEffect(() => {
    let ids: string[] = [];
    try {
      const raw = window.localStorage.getItem(alertsStorageKey);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      if (Array.isArray(parsed)) {
        ids = parsed.filter((id): id is string => typeof id === "string");
      }
    } catch {
      ids = [];
    }
    // localStorage hanya tersedia di klien; dibaca setelah mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSeenAlertIds(ids);
  }, [alertsStorageKey]);

  const toggleSidebar = () => {
    const next = !sidebarCollapsed;
    window.localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
    window.dispatchEvent(new Event(SIDEBAR_EVENT));
  };

  const handleLogout = async () => {
    await logout();
    router.replace("/");
  };

  const query = searchQuery.trim().toLowerCase();
  const txResults = query
    ? store.transactions
        .filter(
          (tx) =>
            tx.description.toLowerCase().includes(query) ||
            getCategoryName(store, tx.category_id).toLowerCase().includes(query),
        )
        .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
        .slice(0, 5)
    : [];
  const walletResults = query
    ? store.wallets
        .filter(
          (wallet) =>
            wallet.name.toLowerCase().includes(query) ||
            (wallet.institution ?? "").toLowerCase().includes(query),
        )
        .slice(0, 4)
    : [];
  const stockResults = query
    ? store.stocks
        .filter((stock) => stock.symbol.toLowerCase().includes(query) || stock.name.toLowerCase().includes(query))
        .slice(0, 5)
    : [];
  const noResults = query.length > 0 && txResults.length === 0 && walletResults.length === 0 && stockResults.length === 0;

  const markAlertsSeen = (ids: string[]) => {
    if (ids.length === 0) return;
    const next = Array.from(new Set([...seenAlertIds, ...ids]));
    setSeenAlertIds(next);
    try {
      window.localStorage.setItem(alertsStorageKey, JSON.stringify(next));
    } catch {
      // Penyimpanan browser tidak tersedia.
    }
  };

  const markAdminNotificationsRead = (ids: string[]) => {
    if (ids.length === 0) return;
    setAdminNotifications((prev) => prev.map((item) => (ids.includes(item.id) ? { ...item, read: true } : item)));
    if (ids.length === 1) {
      void markNotificationReadAction(ids[0]);
    } else {
      void markAllNotificationsReadAction(ids);
    }
  };

  const markAllRead = () => {
    markAlertsSeen(alerts.map((alert) => alert.id));
    markAdminNotificationsRead(unreadAdminNotifications.map((item) => item.id));
  };

  const openAlerts = () => {
    setAlertsOpen(true);
  };

  if (!authReady || !session) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg p-6">
        <div className="w-full max-w-md space-y-3" aria-busy="true" aria-label="Memuat aplikasi">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-28 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!ready && storeError) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg p-6">
        <div className="card-panel w-full max-w-md space-y-4 p-6 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-danger/10 text-danger">
            <WifiOff className="size-5" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h1 className="text-base font-semibold text-ink">Data keuangan gagal dimuat</h1>
            <p role="alert" className="text-sm text-muted-foreground">
              {storeError}
            </p>
          </div>
          <Button
            type="button"
            className="h-11 w-full rounded-xl"
            disabled={retrying}
            onClick={() => {
              if (retrying) return;
              setRetrying(true);
              void (async () => {
                await reloadStore();
                setRetrying(false);
              })();
            }}
          >
            {retrying ? "Memuat ulang..." : "Coba lagi"}
          </Button>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg p-6">
        <div className="w-full max-w-md space-y-3" aria-busy="true" aria-label="Memuat aplikasi">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-28 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <button
        type="button"
        onClick={() => {
          const main = document.getElementById("konten-utama");
          if (!main) return;
          main.setAttribute("tabindex", "-1");
          main.focus({ preventScroll: true });
          main.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        {t("Lewati ke konten")}
      </button>

      <header className="sticky top-0 z-40 border-b border-line bg-bg/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex min-h-11 shrink-0 items-center gap-2.5 pr-1" aria-label="PantauDuit, ke halaman utama">
            <LogoMark shine className="size-9 drop-shadow-[0_8px_16px_rgba(34,197,139,0.25)]" />
            <span className="text-lg font-extrabold tracking-tight text-ink">
              Pantau<span className="text-primary">Duit</span>
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="ml-2 hidden h-10 w-full max-w-[300px] items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-ink md:flex"
            aria-label={t("Cari transaksi, dompet, atau saham")}
          >
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t("Cari transaksi, dompet, saham")}</span>
            <kbd className="ml-auto hidden rounded-md border border-line bg-surface-2 px-1.5 font-sans text-xs text-muted-foreground lg:inline">
              /
            </kbd>
          </button>

          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex size-11 items-center justify-center rounded-full border border-line bg-surface text-muted-foreground transition-colors hover:text-ink sm:size-10 md:hidden"
              aria-label={t("Cari transaksi, dompet, atau saham")}
            >
              <Search className="size-[18px]" aria-hidden="true" />
            </button>

            <div className="hidden h-10 items-center gap-0.5 rounded-full border border-line bg-surface p-0.5 lg:flex">
              <button
                type="button"
                onClick={() => shiftPeriod(-1)}
                className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-2 hover:text-ink"
                aria-label={t("Bulan sebelumnya")}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setPeriod(currentYearMonth())}
                className="h-9 rounded-full px-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-2"
                title="Kembali ke bulan ini"
                aria-label={`${formatMonthYear(period.year, period.month)}. ${t("Kembali ke bulan ini")}`}
              >
                {formatMonthYear(period.year, period.month)}
              </button>
              <button
                type="button"
                onClick={() => shiftPeriod(1)}
                className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-2 hover:text-ink"
                aria-label={t("Bulan berikutnya")}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                void (async () => {
                  const result = await togglePrivacy();
                  if (!result.ok) toast.error(result.error ?? "Preferensi gagal disimpan.");
                })();
              }}
              aria-pressed={hideBalances}
              aria-label={t(hideBalances ? "Tampilkan nominal" : "Sembunyikan nominal")}
              title={t(hideBalances ? "Tampilkan nominal" : "Sembunyikan nominal")}
              className={cn(
                "hidden size-11 items-center justify-center rounded-full border transition-colors sm:flex sm:size-10",
                hideBalances
                  ? "border-primary/40 bg-primary/15 text-primary"
                  : "border-line bg-surface text-muted-foreground hover:border-primary/30 hover:text-ink",
              )}
            >
              {hideBalances ? (
                <EyeOff className="size-[18px]" aria-hidden="true" />
              ) : (
                <Eye className="size-[18px]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={openAlerts}
              className={cn(
                "relative flex size-11 items-center justify-center rounded-full border transition-all sm:size-10",
                alertsOpen
                  ? "border-primary/40 bg-primary/15 text-primary"
                  : "border-line bg-surface text-muted-foreground hover:border-primary/30 hover:text-ink",
              )}
              aria-label={`${t("Notifikasi")}, ${unreadTotal} ${t("belum dibaca")}`}
            >
              <Bell className={cn("size-[18px]", unreadTotal > 0 && "text-primary")} aria-hidden="true" />
              {unreadTotal > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-bg bg-gradient-to-br from-primary to-[#8ff7d4] px-1 text-xs font-bold text-primary-foreground shadow-[0_4px_12px_-4px_var(--primary)]">
                  {unreadTotal > 9 ? "9+" : unreadTotal}
                </span>
              ) : null}
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger
                className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-xs font-bold text-primary-foreground transition-opacity hover:opacity-90 sm:size-9"
                aria-label={t("Profil")}
              >
                {store.profile.avatar_url ? (
                  <HeaderAvatar
                    key={store.profile.avatar_url}
                    src={store.profile.avatar_url}
                    fallback={initialsOf(store.profile.full_name || session.name)}
                  />
                ) : (
                  initialsOf(store.profile.full_name || session.name)
                )}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 border border-line bg-surface p-1">
                <DropdownMenuLabel className="px-2 py-1.5">
                  <span className="block truncate text-sm font-medium text-ink">
                    {store.profile.full_name || session.name}
                  </span>
                  <span className="block truncate text-xs font-normal text-muted-foreground">{session.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push("/settings")} className="gap-2 px-2 py-2">
                  <User className="size-4" aria-hidden="true" />
                  {t("Profil")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push("/settings")} className="gap-2 px-2 py-2">
                  <Settings className="size-4" aria-hidden="true" />
                  {t("Pengaturan")}
                </DropdownMenuItem>
                {isAdmin ? (
                  <DropdownMenuItem onClick={() => router.push(ADMIN_PANEL_PATH)} className="gap-2 px-2 py-2">
                    <ShieldCheck className="size-4" aria-hidden="true" />
                    {t("Dashboard Admin")}
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => void handleLogout()}
                  className="gap-2 px-2 py-2"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  {t("Keluar")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <div className="flex">
        <aside
          className={cn(
            "sticky top-[calc(4rem+env(safe-area-inset-top))] hidden h-[calc(100dvh-4rem-env(safe-area-inset-top))] shrink-0 flex-col border-r border-line/70 bg-bg transition-[width] duration-200 md:flex",
            sidebarCollapsed ? "w-[72px]" : "w-[228px]",
          )}
          aria-label="Sidebar navigasi"
        >
          <div
            className={cn(
              "flex items-center gap-2 pb-1 pt-3",
              sidebarCollapsed ? "justify-center px-2" : "justify-between pl-4 pr-3",
            )}
          >
            {!sidebarCollapsed ? (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">{activeItem ? t(activeItem.label) : "PantauDuit"}</p>
                <p className="truncate text-xs text-muted-foreground">{t("Kontrol keuangan")}</p>
              </div>
            ) : null}
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? t("Lebarkan sidebar") : t("Ciutkan sidebar")}
              title={sidebarCollapsed ? t("Lebarkan sidebar") : t("Ciutkan sidebar")}
              aria-expanded={!sidebarCollapsed}
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-2 hover:text-ink"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="size-4" aria-hidden="true" />
              ) : (
                <ChevronLeft className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {!sidebarCollapsed ? (
            <Link
              href="/pricing"
              className="mx-2.5 mb-1 flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-2.5 py-2 transition-colors hover:border-primary/40 hover:bg-surface-2"
            >
              <span className="min-w-0 text-xs text-muted-foreground">
                Paket <span className="font-semibold text-ink">{entitlements.name}</span>
              </span>
              {plan !== "bareng" ? (
                <span className="shrink-0 text-xs font-semibold text-primary">Upgrade</span>
              ) : (
                <span className="shrink-0 text-xs font-medium text-primary">Aktif</span>
              )}
            </Link>
          ) : null}

          <nav
            aria-label={t("Navigasi utama")}
            className={cn(
              "flex flex-1 flex-col gap-1 overflow-y-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
              sidebarCollapsed ? "items-center px-2" : "px-2.5",
            )}
          >
            {NAV_ITEMS.map((item) => {
              const active = isActivePath(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  aria-label={t(item.label)}
                  title={sidebarCollapsed ? t(item.label) : undefined}
                  className={cn(
                    "group flex items-center transition-colors",
                    sidebarCollapsed
                      ? "justify-center rounded-xl p-1.5"
                      : "w-full gap-2.5 rounded-xl px-2.5 py-1.5",
                    active ? "bg-primary/12" : "hover:bg-surface",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-[10px] transition-colors",
                      active
                        ? "bg-primary text-primary-foreground shadow-[0_6px_14px_-8px_var(--primary)]"
                        : "bg-surface text-muted-foreground group-hover:bg-surface-2 group-hover:text-ink",
                    )}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  {!sidebarCollapsed ? (
                    <span
                      className={cn(
                        "truncate text-sm",
                        active
                          ? "font-semibold text-ink"
                          : "font-medium text-muted-foreground group-hover:text-ink",
                      )}
                    >
                      {t(item.label)}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="mx-auto w-full max-w-[1320px] flex-1 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:pt-6 md:pb-28 lg:px-8">
            {!online ? (
              <div
                role="status"
                className="mb-4 flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-4 py-2.5 text-sm text-warning"
              >
                <WifiOff className="size-4 shrink-0" aria-hidden="true" />
                {t("Koneksi terputus, data mungkin belum terbaru.")}
              </div>
            ) : null}

            <main id="konten-utama" className="space-y-5">
              {children}
            </main>
          </div>
        </div>
      </div>

      {fabOpen ? (
        <button
          type="button"
          aria-label={t("Tutup menu")}
          onClick={() => setFabOpen(false)}
          className="fixed inset-0 z-30 hidden cursor-default bg-bg/25 backdrop-blur-[1px] md:block"
        />
      ) : null}

      <div className="fixed bottom-6 right-5 z-40 hidden sm:right-6 md:block">
        <div className="flex flex-col items-end gap-3">
          {fabOpen ? (
            <div className="quick-action relative w-72 overflow-hidden rounded-2xl border border-line/80 bg-surface/95 p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] backdrop-blur-xl">
              <span
                className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent"
                aria-hidden="true"
              />
              <p className="px-2.5 pb-1.5 pt-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                {t("Catat cepat")}
              </p>
              <div className="space-y-1">
                {QUICK_ACTIONS.map((action, index) => {
                  const Icon = action.icon;
                  return (
                    <button
                      key={action.type}
                      type="button"
                      onClick={() => {
                        setFabOpen(false);
                        openTransactionDialog({ type: action.type });
                      }}
                      aria-label={t(`Catat ${action.label}`)}
                      className={cn(
                        "quick-action group flex w-full items-center gap-3 rounded-xl border border-transparent px-2.5 py-2 text-left transition-all duration-200 active:scale-[0.98]",
                        action.hover,
                      )}
                      style={{ animationDelay: `${index * 45}ms` }}
                    >
                      <span
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-xl ring-1",
                          action.tile,
                        )}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink">{t(action.label)}</span>
                        <span className="block truncate text-xs text-muted-foreground">{t(action.hint)}</span>
                      </span>
                      <ChevronRight
                        className="size-4 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => setFabOpen((open) => !open)}
            aria-label={fabOpen ? t("Tutup menu") : t("Tambah transaksi")}
            aria-expanded={fabOpen}
            aria-haspopup="menu"
            title={fabOpen ? t("Tutup menu") : t("Tambah transaksi")}
            className={cn(
              "flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_14px_32px_-10px_rgba(0,0,0,0.6)] transition-all duration-200 hover:bg-primary-hover",
              fabOpen && "rotate-45 scale-105",
            )}
          >
            <Plus className="size-6" aria-hidden="true" />
          </button>
        </div>
      </div>

      <AiChatWidget />

      <nav
        aria-label={t("Navigasi bawah")}
        className="fixed inset-x-0 bottom-0 z-40 grid h-[calc(68px+env(safe-area-inset-bottom))] grid-cols-5 items-center border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        {NAV_ITEMS.slice(0, 2).map((item) => {
          const Icon = item.icon;
          const active = isActivePath(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "mx-1 flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium transition-colors",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-lg transition-colors",
                  active ? "bg-primary/15" : "",
                )}
              >
                <Icon className="size-[18px]" aria-hidden="true" />
              </span>
              {t(item.label)}
            </Link>
          );
        })}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => setMobileQuickOpen((open) => !open)}
            aria-label={mobileQuickOpen ? t("Tutup menu") : t("Tambah transaksi")}
            aria-expanded={mobileQuickOpen}
            aria-haspopup="menu"
            className={cn(
              "-mt-8 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-bg transition-all duration-200 hover:bg-primary-hover",
              mobileQuickOpen && "rotate-45",
            )}
          >
            <Plus className="size-6" aria-hidden="true" />
          </button>
        </div>
        {[NAV_ITEMS[2]].map((item) => {
          const Icon = item.icon;
          const active = isActivePath(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "mx-1 flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium transition-colors",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-lg transition-colors",
                  active ? "bg-primary/15" : "",
                )}
              >
                <Icon className="size-[18px]" aria-hidden="true" />
              </span>
              {t(item.label)}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={cn(
            "mx-1 flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium transition-colors",
            NAV_ITEMS.slice(3).some((item) => isActivePath(pathname, item.href))
              ? "text-primary"
              : "text-muted-foreground",
          )}
          aria-label={t("Menu lainnya")}
        >
          <span
            className={cn(
              "flex size-8 items-center justify-center rounded-lg transition-colors",
              NAV_ITEMS.slice(3).some((item) => isActivePath(pathname, item.href)) ? "bg-primary/15" : "",
            )}
          >
            <DynamicIcon name="circle-ellipsis" className="size-[18px]" />
          </span>
          {t("Lainnya")}
        </button>
      </nav>

      {mobileQuickOpen ? (
        <>
          <button
            type="button"
            aria-label={t("Tutup menu")}
            onClick={() => setMobileQuickOpen(false)}
            className="fixed inset-0 z-30 cursor-default bg-bg/60 backdrop-blur-sm md:hidden"
          />
          <div className="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 md:hidden">
            <div className="quick-action relative overflow-hidden rounded-2xl border border-line/80 bg-surface/95 p-2 shadow-[0_24px_60px_-18px_rgba(0,0,0,0.85)] backdrop-blur-xl">
              <span
                className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent"
                aria-hidden="true"
              />
              <p className="px-2.5 pb-1.5 pt-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                {t("Catat cepat")}
              </p>
              <div className="space-y-1">
                {QUICK_ACTIONS.map((action, index) => {
                  const Icon = action.icon;
                  return (
                    <button
                      key={action.type}
                      type="button"
                      onClick={() => {
                        setMobileQuickOpen(false);
                        openTransactionDialog({ type: action.type });
                      }}
                      aria-label={t(`Catat ${action.label}`)}
                      className={cn(
                        "quick-action group flex w-full items-center gap-3 rounded-xl border border-transparent px-2.5 py-2.5 text-left transition-all duration-200 active:scale-[0.98]",
                        action.hover,
                      )}
                      style={{ animationDelay: `${index * 45}ms` }}
                    >
                      <span
                        className={cn(
                          "flex size-10 shrink-0 items-center justify-center rounded-xl ring-1",
                          action.tile,
                        )}
                      >
                        <Icon className="size-[18px]" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink">{t(action.label)}</span>
                        <span className="block truncate text-xs text-muted-foreground">{t(action.hint)}</span>
                      </span>
                      <ChevronRight
                        className="size-4 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      ) : null}

      <Dialog
        open={searchOpen}
        onOpenChange={(next) => {
          setSearchOpen(next);
          if (!next) setSearchQuery("");
        }}
      >
        <DialogContent className="top-16 w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] max-w-xl translate-y-0 gap-3 rounded-2xl border border-line bg-surface p-4 sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">{t("Pencarian")}</DialogTitle>
            <DialogDescription className="sr-only">{t("Cari transaksi, dompet, atau saham")}.</DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={t("Cari transaksi, dompet, saham")}
            aria-label={t("Pencarian")}
            className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
          />
          <div className="max-h-[55dvh] space-y-4 overflow-y-auto">
            {query.length === 0 ? (
              <p className="py-2 text-xs text-muted-foreground">{t("Ketik kata kunci.")}</p>
            ) : null}
            {noResults ? (
              <EmptyState
                title={`${t("Tidak ada hasil untuk")} "${searchQuery.trim()}"`}
                description={t("Coba kata kunci lain.")}
              />
            ) : null}
            {txResults.length > 0 ? (
              <div className="space-y-1">
                <p className="section-label">{t("Transaksi")}</p>
                {txResults.map((tx) => (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery("");
                      router.push(
                        `/transactions?type=${tx.type}&search=${encodeURIComponent(
                          tx.description.trim() || getCategoryName(store, tx.category_id),
                        )}`,
                      );
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-surface-2"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-ink">
                        {tx.description.trim() || getCategoryName(store, tx.category_id)}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {getCategoryName(store, tx.category_id)} · {formatDateID(tx.occurred_at)}
                      </span>
                    </span>
                    <Money
                      value={tx.type === "expense" ? -tx.amount : tx.amount}
                      signed
                      className={cn("text-sm font-medium", tx.type === "expense" ? "text-danger" : "text-primary")}
                    />
                  </button>
                ))}
              </div>
            ) : null}
            {walletResults.length > 0 ? (
              <div className="space-y-1">
                <p className="section-label">{t("Dompet")}</p>
                {walletResults.map((wallet) => (
                  <Link
                    key={wallet.id}
                    href={`/wallets/${wallet.id}`}
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery("");
                    }}
                    className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-surface-2"
                  >
                    <span className="flex items-center gap-2 text-sm text-ink">
                      <IconBadge
                        icon={<DynamicIcon name={wallet.icon} className="size-4" />}
                        color={wallet.color}
                        className="size-8 rounded-lg"
                      />
                      {wallet.name}
                    </span>
                    <Money value={wallet.current_balance} className="text-sm font-medium text-ink" />
                  </Link>
                ))}
              </div>
            ) : null}
            {stockResults.length > 0 ? (
              <div className="space-y-1">
                <p className="section-label">{t("Saham")}</p>
                {stockResults.map((stock) => (
                  <Link
                    key={stock.symbol}
                    href={`/investments/${stock.symbol}`}
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery("");
                    }}
                    className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-surface-2"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink">{stock.symbol}</span>
                      <span className="block truncate text-xs text-muted-foreground">{stock.name}</span>
                    </span>
                    <Money value={stock.last_price} className="text-sm text-ink" />
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={alertsOpen} onOpenChange={setAlertsOpen}>
        <DialogContent className="flex w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] max-w-md flex-col gap-0 overflow-hidden rounded-2xl border border-line bg-surface p-0 sm:max-w-md">
          <div className="relative overflow-hidden border-b border-line bg-gradient-to-br from-primary/14 via-surface-2/80 to-transparent p-4 sm:p-5">
            <div
              className="pointer-events-none absolute -right-12 -top-16 size-44 rounded-full bg-primary/15 blur-3xl"
              aria-hidden="true"
            />
            <DialogHeader className="relative space-y-0 p-0 text-left">
              <div className="flex items-center gap-3 pr-8">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-[#8ff7d4] text-primary-foreground shadow-[0_12px_28px_-14px_var(--primary)] sm:size-11">
                  <Bell className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <DialogTitle className="text-base font-semibold text-ink">{t("Notifikasi")}</DialogTitle>
                  <DialogDescription className="text-xs text-muted-foreground">
                    {unreadTotal > 0
                      ? `${unreadTotal} ${t("notifikasi belum dibaca")}`
                      : alerts.length > 0 || adminNotifications.length > 0
                        ? t("Semua notifikasi sudah dibaca")
                        : t("Tidak ada notifikasi baru")}
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>
            {unreadTotal > 0 ? (
              <button
                type="button"
                onClick={markAllRead}
                className="relative mt-3 inline-flex h-11 items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary/15 sm:h-9"
              >
                <CheckCheck className="size-3.5" aria-hidden="true" />
                {t("Tandai semua dibaca")}
              </button>
            ) : null}
          </div>

          <div className="max-h-[55dvh] flex-1 overflow-y-auto p-3.5 sm:max-h-[60dvh] sm:p-4">
            {alerts.length === 0 && adminNotifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                  <CircleCheck className="size-7" aria-hidden="true" />
                </span>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-ink">{t("Semua aman")}</p>
                  <p className="mx-auto max-w-[240px] text-xs leading-relaxed text-muted-foreground">
                    {t("Belum ada peringatan anggaran, target, atau arus kas untuk periode ini.")}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {adminNotifications.length > 0 ? (
                  <ul className="space-y-2">
                    {adminNotifications.map((item) => {
                      const unread = !item.read;
                      const warning = item.severity === "warning";
                      const success = item.severity === "success";
                      const cardClass = warning
                        ? "border-warning/30 bg-warning/10 hover:bg-warning/15"
                        : success
                          ? "border-primary/30 bg-primary/10 hover:bg-primary/15"
                          : "border-brand-blue/25 bg-brand-blue/10 hover:bg-brand-blue/15";
                      const iconClass = warning
                        ? "bg-warning/15 text-warning ring-warning/25"
                        : success
                          ? "bg-primary/15 text-primary ring-primary/25"
                          : "bg-brand-blue/15 text-brand-blue ring-brand-blue/25";
                      const content = (
                        <>
                          <span
                            className={cn(
                              "relative mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ring-1",
                              iconClass,
                            )}
                          >
                            <Megaphone className="size-4" aria-hidden="true" />
                            {unread ? (
                              <span
                                className={cn(
                                  "absolute -right-0.5 -top-0.5 size-2.5 rounded-full ring-2 ring-surface",
                                  warning ? "bg-warning" : success ? "bg-primary" : "bg-brand-blue",
                                )}
                                aria-label={t("Belum dibaca")}
                              />
                            ) : null}
                          </span>
                          <span className="min-w-0 flex-1 space-y-1">
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="min-w-0 break-words text-sm font-medium leading-snug text-ink">
                                {item.title}
                              </span>
                              <span
                                className={cn(
                                  "shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold",
                                  warning
                                    ? "border-warning/25 bg-warning/10 text-warning"
                                    : success
                                      ? "border-primary/25 bg-primary/10 text-primary"
                                      : "border-brand-blue/25 bg-brand-blue/10 text-brand-blue",
                                )}
                              >
                                {t(success ? "Pengumuman" : warning ? "Penting" : "Info")}
                              </span>
                            </span>
                            <span className="block whitespace-pre-wrap break-words text-xs leading-relaxed text-muted-foreground">
                              {item.body}
                            </span>
                            <span className="block text-xs text-muted-foreground/70">
                              {formatDateTimeID(item.createdAt)}
                            </span>
                          </span>
                        </>
                      );
                      return (
                        <li key={item.id}>
                          {item.href ? (
                            <Link
                              href={item.href}
                              onClick={() => {
                                markAdminNotificationsRead([item.id]);
                                setAlertsOpen(false);
                              }}
                              className={cn("flex items-start gap-3 rounded-xl border p-3 transition-colors", cardClass)}
                            >
                              {content}
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() => markAdminNotificationsRead([item.id])}
                              className={cn(
                                "flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors",
                                cardClass,
                              )}
                            >
                              {content}
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
                {alerts.length > 0 ? (
              <ul className="space-y-2">
                {alerts.map((alert) => {
                  const unread = !seenAlertIds.includes(alert.id);
                  const danger = alert.severity === "danger";
                  const warning = alert.severity === "warning";
                  return (
                    <li key={alert.id}>
                      <Link
                        href={alert.href}
                        onClick={() => {
                          markAlertsSeen([alert.id]);
                          setAlertsOpen(false);
                        }}
                        className={cn(
                          "flex items-start gap-3 rounded-xl border p-3 transition-colors",
                          danger
                            ? "border-danger/30 bg-danger/10 hover:bg-danger/15"
                            : warning
                              ? "border-warning/30 bg-warning/10 hover:bg-warning/15"
                              : "border-brand-blue/25 bg-brand-blue/10 hover:bg-brand-blue/15",
                        )}
                      >
                        <span
                          className={cn(
                            "relative mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ring-1",
                            danger
                              ? "bg-danger/15 text-danger ring-danger/25"
                              : warning
                                ? "bg-warning/15 text-warning ring-warning/25"
                                : "bg-brand-blue/15 text-brand-blue ring-brand-blue/25",
                          )}
                        >
                          {danger || warning ? (
                            <TriangleAlert className="size-4" aria-hidden="true" />
                          ) : (
                            <Info className="size-4" aria-hidden="true" />
                          )}
                          {unread ? (
                            <span
                              className={cn(
                                "absolute -right-0.5 -top-0.5 size-2.5 rounded-full ring-2 ring-surface",
                                danger ? "bg-danger" : warning ? "bg-warning" : "bg-brand-blue",
                              )}
                              aria-label={t("Belum dibaca")}
                            />
                          ) : null}
                        </span>
                        <span className="min-w-0 flex-1 space-y-1">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="min-w-0 break-words text-sm font-medium leading-snug text-ink">
                              {alert.title}
                            </span>
                            <span
                              className={cn(
                                "shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold",
                                danger
                                  ? "border-danger/25 bg-danger/10 text-danger"
                                  : warning
                                    ? "border-warning/25 bg-warning/10 text-warning"
                                    : "border-brand-blue/25 bg-brand-blue/10 text-brand-blue",
                              )}
                            >
                              {t(danger ? "Kritis" : warning ? "Peringatan" : "Info")}
                            </span>
                          </span>
                          <span className="block whitespace-pre-wrap break-words text-xs leading-relaxed text-muted-foreground">
                            {alert.description}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
                ) : null}
              </div>
            )}
          </div>

          <div className="border-t border-line px-4 py-3 text-xs text-muted-foreground sm:px-5">
            {t("Peringatan keuangan dihitung otomatis. Pengumuman berasal dari admin PantauDuit.")}
          </div>
        </DialogContent>
      </Dialog>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl border-line bg-surface px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <SheetHeader className="p-0 pb-2 pr-12">
            <SheetTitle className="text-base font-semibold text-ink">{t("Menu lainnya")}</SheetTitle>
            <SheetDescription className="sr-only">Daftar modul.</SheetDescription>
          </SheetHeader>
          <nav aria-label={t("Menu lainnya")} className="grid grid-cols-2 gap-2">
            {NAV_ITEMS.slice(3).map((item) => {
              const Icon = item.icon;
              const active = isActivePath(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl border px-3 py-3 text-sm font-medium transition-colors",
                    active
                      ? "border-primary/40 bg-primary/15 text-primary"
                      : "border-line bg-surface-2 text-ink hover:border-primary/40",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {t(item.label)}
                </Link>
              );
            })}
          </nav>
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-3">
            <span className="truncate text-xs text-muted-foreground">{session.email}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-xl border-line"
              onClick={() => {
                setMoreOpen(false);
                void handleLogout();
              }}
            >
              <LogOut className="size-4" aria-hidden="true" />
              {t("Keluar")}
            </Button>
          </div>
        </SheetContent>
      </Sheet>

    </div>
  );
}
