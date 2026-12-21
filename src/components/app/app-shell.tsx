"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Bell,
  ChartColumn,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Eye,
  EyeOff,
  FileText,
  Gem,
  LayoutDashboard,
  LogOut,
  Plus,
  Search,
  Settings,
  Sparkles,
  Target,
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
import { sanitizeStoreForAi } from "@/lib/ai/tools";
import { getAlerts, getCategoryName, getSpendingAnomalies } from "@/lib/finance";
import { currentYearMonth, formatDateID, formatMonthYear, formatPercent, formatRupiah, todayISO } from "@/lib/format";
import {
  markAnomalyNotified,
  parseAnomalyNotifyState,
  pickAnomalyToNotify,
} from "@/lib/anomaly-notify";
import { cn } from "@/lib/utils";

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

function fallbackAnomalyText(anomaly: ReturnType<typeof getSpendingAnomalies>[number]): string {
  const changeText =
    anomaly.delta_pct !== null ? `naik ${formatPercent(anomaly.delta_pct)}` : "meningkat signifikan";
  return `Pengeluaran ${anomaly.category_name} bulan ini ${formatRupiah(anomaly.amount)}, ${changeText} dibanding rata-rata 3 bulan sebelumnya (${formatRupiah(anomaly.previous_average)}).`;
}

export function AppShell({ children }: { children: ReactNode }) {
  const {
    store,
    ready,
    session,
    authReady,
    logout,
    period,
    shiftPeriod,
    setPeriod,
    togglePrivacy,
    storeError,
    reloadStore,
  } = useStore();
  const { openTransactionDialog } = useTransactionDialog();
  const router = useRouter();
  const pathname = usePathname();

  const sidebarCollapsed = useSyncExternalStore(subscribeSidebar, getSidebarCollapsed, getSidebarServerSnapshot);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [seenAlertIds, setSeenAlertIds] = useState<string[]>([]);
  const [alertInsight, setAlertInsight] = useState<{
    text: string;
    mode: "llm" | "fallback";
    title?: string;
  } | null>(null);
  const [alertInsightLoading, setAlertInsightLoading] = useState(false);
  const anomalyNotifyBusyRef = useRef(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [online, setOnline] = useState(true);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!authReady) return;
    if (!session) router.replace("/login");
  }, [authReady, session, router]);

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
  const hideBalances = store.profile.hide_balances;
  const anomalies = useMemo(
    () => (hideBalances ? [] : getSpendingAnomalies(store)),
    [store, hideBalances],
  );
  const anomalyNotifyStorageKey = `catatduit-anomaly-notify:${session?.email ?? "anon"}`;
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

  useEffect(() => {
    if (!ready || !session || hideBalances || anomalies.length === 0) return;
    if (anomalyNotifyBusyRef.current) return;
    let state = parseAnomalyNotifyState(null);
    try {
      state = parseAnomalyNotifyState(window.localStorage.getItem(anomalyNotifyStorageKey));
    } catch {
      return;
    }
    const now = Date.now();
    const anomaly = pickAnomalyToNotify(anomalies, state, now);
    if (!anomaly) return;
    anomalyNotifyBusyRef.current = true;
    const next = markAnomalyNotified(state, anomaly.id, now);
    try {
      window.localStorage.setItem(anomalyNotifyStorageKey, JSON.stringify(next));
    } catch {
      // Penyimpanan browser tidak tersedia; notifikasi tetap dibatasi satu per sesi.
    }
    void (async () => {
      let text = "";
      let mode: "llm" | "fallback" = "fallback";
      let title = `Pengeluaran ${anomaly.category_name} tidak wajar`;
      try {
        const response = await fetch("/api/ai/anomaly-insight", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ store: sanitizeStoreForAi(store), anomalyId: anomaly.id }),
        });
        if (response.ok) {
          const data = (await response.json()) as { text?: unknown; mode?: unknown; title?: unknown };
          if (typeof data.text === "string" && data.text.trim()) {
            text = data.text.trim();
            mode = data.mode === "llm" ? "llm" : "fallback";
          }
          if (typeof data.title === "string" && data.title.trim()) title = data.title.trim();
        }
      } catch {
        // Pakai teks cadangan lokal.
      }
      if (!text) text = fallbackAnomalyText(anomaly);
      toast.warning(title, {
        description: `${mode === "llm" ? "Prediksi AI" : "Prediksi otomatis"}: ${text}`,
        duration: 10_000,
      });
      anomalyNotifyBusyRef.current = false;
    })();
  }, [ready, session, hideBalances, anomalies, store, anomalyNotifyStorageKey]);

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

  const loadAlertInsight = async () => {
    const anomaly = anomalies[0];
    if (hideBalances || !anomaly) {
      setAlertInsight(null);
      setAlertInsightLoading(false);
      return;
    }
    setAlertInsightLoading(true);
    setAlertInsight(null);
    try {
      const response = await fetch("/api/ai/anomaly-insight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store: sanitizeStoreForAi(store),
          anomalyId: anomaly.id,
        }),
      });
      if (!response.ok) {
        setAlertInsight(null);
        return;
      }
      const data = (await response.json()) as { text?: unknown; mode?: unknown; title?: unknown };
      if (typeof data.text === "string" && data.text.trim()) {
        setAlertInsight({
          text: data.text.trim(),
          mode: data.mode === "llm" ? "llm" : "fallback",
          title: typeof data.title === "string" && data.title.trim() ? data.title.trim() : undefined,
        });
      } else {
        setAlertInsight(null);
      }
    } catch {
      setAlertInsight(null);
    } finally {
      setAlertInsightLoading(false);
    }
  };

  const openAlerts = () => {
    setAlertsOpen(true);
    if (alerts.length > 0) {
      const ids = alerts.map((alert) => alert.id);
      const next = Array.from(new Set([...seenAlertIds, ...ids]));
      setSeenAlertIds(next);
      try {
        window.localStorage.setItem(alertsStorageKey, JSON.stringify(next));
      } catch {
        // Penyimpanan browser tidak tersedia.
      }
    }
    void loadAlertInsight();
  };

  if (!authReady || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg p-6">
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
      <div className="flex min-h-screen items-center justify-center bg-bg p-6">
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
      <div className="flex min-h-screen items-center justify-center bg-bg p-6">
        <div className="w-full max-w-md space-y-3" aria-busy="true" aria-label="Memuat aplikasi">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-28 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg text-ink">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Lewati ke konten
      </a>

      <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-xl">
        <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/dashboard" className="flex shrink-0 items-center gap-2.5 pr-1" aria-label="PantauDuit, ke Dashboard">
            <LogoMark className="size-9 drop-shadow-[0_8px_16px_rgba(34,197,139,0.25)]" />
            <span className="text-lg font-extrabold tracking-tight text-ink">
              Pantau<span className="text-primary">Duit</span>
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="ml-2 hidden h-10 w-full max-w-[300px] items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-ink md:flex"
            aria-label="Cari transaksi, dompet, atau saham"
          >
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Cari transaksi, dompet, saham</span>
            <kbd className="ml-auto hidden rounded-md border border-line bg-surface-2 px-1.5 font-sans text-xs text-muted-foreground lg:inline">
              /
            </kbd>
          </button>

          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex size-10 items-center justify-center rounded-full border border-line bg-surface text-muted-foreground transition-colors hover:text-ink md:hidden"
              aria-label="Cari transaksi, dompet, atau saham"
            >
              <Search className="size-[18px]" aria-hidden="true" />
            </button>

            <div className="hidden h-10 items-center gap-0.5 rounded-full border border-line bg-surface p-0.5 lg:flex">
              <button
                type="button"
                onClick={() => shiftPeriod(-1)}
                className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-2 hover:text-ink"
                aria-label="Bulan sebelumnya"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setPeriod(currentYearMonth())}
                className="h-9 rounded-full px-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-2"
                title="Kembali ke bulan ini"
                aria-label={`Periode ${formatMonthYear(period.year, period.month)}. Kembali ke bulan ini`}
              >
                {formatMonthYear(period.year, period.month)}
              </button>
              <button
                type="button"
                onClick={() => shiftPeriod(1)}
                className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-2 hover:text-ink"
                aria-label="Bulan berikutnya"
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
              aria-label={hideBalances ? "Tampilkan nominal" : "Sembunyikan nominal"}
              title={hideBalances ? "Tampilkan nominal" : "Sembunyikan nominal"}
              className={cn(
                "hidden size-10 items-center justify-center rounded-full border transition-colors sm:flex",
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
              className="relative flex size-10 items-center justify-center rounded-full border border-line bg-surface text-muted-foreground transition-colors hover:border-primary/30 hover:text-ink"
              aria-label={`Notifikasi, ${unreadAlerts.length} belum dibaca`}
            >
              <Bell className="size-[18px]" aria-hidden="true" />
              {unreadAlerts.length > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-bg bg-danger px-1 text-xs font-semibold text-white">
                  {unreadAlerts.length}
                </span>
              ) : null}
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger
                className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-xs font-bold text-primary-foreground transition-opacity hover:opacity-90"
                aria-label="Menu akun"
              >
                {store.profile.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={store.profile.avatar_url}
                    alt=""
                    className="size-full object-cover"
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
                  Profil
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push("/settings")} className="gap-2 px-2 py-2">
                  <Settings className="size-4" aria-hidden="true" />
                  Pengaturan
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => void handleLogout()}
                  className="gap-2 px-2 py-2"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  Keluar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <div className="flex">
        <aside
          className={cn(
            "sticky top-16 hidden h-[calc(100vh-4rem)] shrink-0 flex-col border-r border-line/70 bg-bg transition-[width] duration-200 md:flex",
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
                <p className="truncate text-sm font-bold text-ink">{activeItem?.label ?? "PantauDuit"}</p>
                <p className="truncate text-xs text-muted-foreground">Kontrol keuangan</p>
              </div>
            ) : null}
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? "Lebarkan sidebar" : "Ciutkan sidebar"}
              title={sidebarCollapsed ? "Lebarkan sidebar" : "Ciutkan sidebar"}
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

          <nav
            aria-label="Navigasi utama"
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
                  aria-label={item.label}
                  title={sidebarCollapsed ? item.label : undefined}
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
                      {item.label}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="mx-auto w-full max-w-[1320px] flex-1 px-4 pb-24 pt-5 sm:px-6 sm:pt-6 md:pb-28 lg:px-8">
            {!online ? (
              <div
                role="status"
                className="mb-4 flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-4 py-2.5 text-sm text-warning"
              >
                <WifiOff className="size-4 shrink-0" aria-hidden="true" />
                Koneksi terputus, data mungkin belum terbaru.
              </div>
            ) : null}

            <main id="konten-utama" className="space-y-5">
              {children}
            </main>
          </div>
        </div>
      </div>

      <div className="fixed bottom-6 right-5 z-30 hidden sm:right-6 md:flex">
        <button
          type="button"
          onClick={() => openTransactionDialog()}
          aria-label="Tambah transaksi"
          title="Tambah transaksi"
          className="flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_14px_32px_-10px_rgba(0,0,0,0.6)] transition-colors hover:bg-primary-hover"
        >
          <Plus className="size-6" aria-hidden="true" />
        </button>
      </div>

      <AiChatWidget />

      <nav
        aria-label="Navigasi bawah"
        className="fixed inset-x-0 bottom-0 z-40 grid h-[68px] grid-cols-5 items-center border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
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
              {item.label}
            </Link>
          );
        })}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => openTransactionDialog()}
            aria-label="Tambah transaksi"
            className="-mt-8 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-bg transition-colors hover:bg-primary-hover"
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
              {item.label}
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
          aria-label="Menu lainnya"
        >
          <span
            className={cn(
              "flex size-8 items-center justify-center rounded-lg transition-colors",
              NAV_ITEMS.slice(3).some((item) => isActivePath(pathname, item.href)) ? "bg-primary/15" : "",
            )}
          >
            <DynamicIcon name="circle-ellipsis" className="size-[18px]" />
          </span>
          Lainnya
        </button>
      </nav>

      <Dialog
        open={searchOpen}
        onOpenChange={(next) => {
          setSearchOpen(next);
          if (!next) setSearchQuery("");
        }}
      >
        <DialogContent className="top-16 w-[calc(100%-1.5rem)] max-w-xl translate-y-0 gap-3 rounded-2xl border border-line bg-surface p-4 sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">Pencarian</DialogTitle>
            <DialogDescription className="sr-only">Cari transaksi, dompet, atau saham.</DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Cari transaksi, dompet, saham"
            aria-label="Kata kunci pencarian"
            className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
          />
          <div className="max-h-[55vh] space-y-4 overflow-y-auto">
            {query.length === 0 ? (
              <p className="py-2 text-xs text-muted-foreground">Ketik kata kunci.</p>
            ) : null}
            {noResults ? (
              <EmptyState
                title={`Tidak ada hasil untuk "${searchQuery.trim()}"`}
                description="Coba kata kunci lain."
              />
            ) : null}
            {txResults.length > 0 ? (
              <div className="space-y-1">
                <p className="section-label">Transaksi</p>
                {txResults.map((tx) => (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery("");
                      router.push(`/transactions?type=${tx.type}&search=${encodeURIComponent(tx.description)}`);
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-surface-2"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-ink">{tx.description}</span>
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
                <p className="section-label">Dompet</p>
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
                <p className="section-label">Saham</p>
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
        <DialogContent className="w-[calc(100%-1.5rem)] max-w-md rounded-2xl border border-line bg-surface p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">Perlu Perhatian</DialogTitle>
            <DialogDescription className="sr-only">Peringatan bulan berjalan.</DialogDescription>
          </DialogHeader>
          {anomalies.length > 0 ? (
            <div className="rounded-xl border border-primary/25 bg-primary/10 p-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                <Sparkles className="size-3.5" aria-hidden="true" />
                {alertInsight?.mode === "llm" ? "Prediksi AI" : "Prediksi otomatis"}
              </p>
              {hideBalances ? (
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Mode privasi aktif: prediksi nominal disembunyikan.
                </p>
              ) : alertInsightLoading ? (
                <div className="mt-2 space-y-1.5" aria-busy="true" aria-label="Menyusun prediksi">
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-4/5" />
                </div>
              ) : alertInsight ? (
                <>
                  {alertInsight.title ? (
                    <p className="mt-1 text-sm font-medium text-ink">{alertInsight.title}</p>
                  ) : null}
                  <p className="mt-1 text-xs leading-relaxed text-ink">{alertInsight.text}</p>
                </>
              ) : null}
            </div>
          ) : null}
          {alerts.length === 0 ? (
            <EmptyState
              icon={<CircleCheck className="size-5 text-primary" aria-hidden="true" />}
              title="Tidak ada peringatan"
              description="Semua aman."
            />
          ) : (
            <ul className="space-y-2">
              {alerts.map((alert) => (
                <li key={alert.id}>
                  <Link
                    href={alert.href}
                    onClick={() => setAlertsOpen(false)}
                    className={cn(
                      "flex items-start gap-3 rounded-xl border p-3 transition-colors",
                      alert.severity === "danger"
                        ? "border-danger/30 bg-danger/10 hover:bg-danger/15"
                        : alert.severity === "warning"
                          ? "border-warning/30 bg-warning/10 hover:bg-warning/15"
                          : "border-line bg-surface-2",
                    )}
                  >
                    <TriangleAlert
                      className={cn(
                        "mt-0.5 size-4 shrink-0",
                        alert.severity === "danger" ? "text-danger" : "text-warning",
                      )}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 space-y-0.5">
                      <span className="block text-sm font-medium text-ink">{alert.title}</span>
                      <span className="block text-xs text-muted-foreground">{alert.description}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-2xl border-line bg-surface p-4">
          <SheetHeader className="p-0 pb-2">
            <SheetTitle className="text-base font-semibold text-ink">Menu lainnya</SheetTitle>
            <SheetDescription className="sr-only">Daftar modul.</SheetDescription>
          </SheetHeader>
          <nav aria-label="Menu lainnya" className="grid grid-cols-2 gap-2">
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
                  {item.label}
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
              Keluar
            </Button>
          </div>
        </SheetContent>
      </Sheet>

    </div>
  );
}
