"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Bell,
  ChartColumn,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CircleCheck,
  Eye,
  EyeOff,
  FileText,
  Gem,
  Info,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  Plus,
  Search,
  Settings,
  Target,
  TrendingUp,
  TriangleAlert,
  User,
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
import { ConfirmDialog, IconBadge, StatusBadge } from "@/components/controls";
import { EmptyState } from "@/components/states";
import { Money } from "@/components/money";
import { DynamicIcon } from "@/components/icons";
import { useTransactionDialog } from "@/components/app/transaction-dialog";
import { useStore } from "@/lib/store";
import { getAlerts, getCategoryName } from "@/lib/finance";
import { currentYearMonth, formatDateID, formatMonthYear } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/transactions", label: "Transaksi", icon: ArrowLeftRight },
  { href: "/statistics", label: "Statistik", icon: ChartColumn },
  { href: "/wallets", label: "Dompet", icon: Wallet },
  { href: "/assets", label: "Aset", icon: Gem },
  { href: "/investments", label: "Investasi", icon: TrendingUp },
  { href: "/saving-goals", label: "Target Tabungan", icon: Target },
  { href: "/assistant", label: "AI Assistant", icon: MessageSquareText },
  { href: "/reports", label: "Laporan", icon: FileText },
  { href: "/settings", label: "Pengaturan", icon: Settings },
];

const SIDEBAR_KEY = "catatduit.sidebar.v1";

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CD";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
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
    clearDemoData,
  } = useStore();
  const { openTransactionDialog } = useTransactionDialog();
  const router = useRouter();
  const pathname = usePathname();

  const [collapsed, setCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [online, setOnline] = useState(true);
  const [clearDemoOpen, setClearDemoOpen] = useState(false);

  useEffect(() => {
    if (!authReady) return;
    if (!session) router.replace("/login");
  }, [authReady, session, router]);

  useEffect(() => {
    let next = false;
    try {
      const stored = window.localStorage.getItem(SIDEBAR_KEY);
      if (stored === "1") next = true;
      else if (stored === "0") next = false;
      else next = window.innerWidth < 1024;
    } catch {
      next = false;
    }
    // Preferensi sidebar dibaca dari localStorage setelah mount agar tidak bentrok dengan hasil SSR.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCollapsed(next);
  }, []);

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

  const alerts = useMemo(() => getAlerts(store), [store]);
  const hideBalances = store.profile.hide_balances;

  const handleLogout = async () => {
    await logout();
    router.replace("/");
  };

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
      } catch {
        // preferensi sidebar tetap berlaku di sesi ini
      }
      return next;
    });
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

  if (!authReady || !ready || !session) {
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

  const sidebarWidth = collapsed ? 72 : 240;

  return (
    <div className="min-h-screen bg-bg text-ink">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Lewati ke konten
      </a>

      <div className="flex">
        <aside
          className="sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-surface md:flex"
          style={{ width: sidebarWidth }}
          aria-label="Sidebar navigasi"
        >
          <Link
            href="/dashboard"
            className={cn(
              "flex h-16 items-center gap-2.5 border-b border-line px-4",
              collapsed && "justify-center px-0",
            )}
            aria-label="CatatDuit, ke Dashboard"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Wallet className="size-5" aria-hidden="true" />
            </span>
            {!collapsed ? <span className="text-lg font-bold tracking-tight text-ink">CatatDuit</span> : null}
          </Link>

          <nav aria-label="Navigasi utama" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
            {NAV_ITEMS.map((item) => {
              const active = isActivePath(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    "flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors",
                    collapsed && "justify-center px-0",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-surface-2 hover:text-ink",
                  )}
                >
                  <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                  {!collapsed ? <span className="truncate">{item.label}</span> : null}
                </Link>
              );
            })}
          </nav>

          <div className="space-y-2 border-t border-line p-3">
            {store.is_demo && !collapsed ? (
              <div className="px-2">
                <StatusBadge tone="warning">Data contoh</StatusBadge>
              </div>
            ) : null}
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
              title={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
              className={cn(
                "flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-2 hover:text-ink",
                collapsed && "justify-center px-0",
              )}
            >
              {collapsed ? (
                <ChevronsRight className="size-[18px]" aria-hidden="true" />
              ) : (
                <ChevronsLeft className="size-[18px]" aria-hidden="true" />
              )}
              {!collapsed ? <span>Ciutkan</span> : null}
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-bg px-4 sm:px-6 lg:px-8">
            <Link href="/dashboard" className="flex items-center gap-2 md:hidden" aria-label="CatatDuit">
              <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <Wallet className="size-5" aria-hidden="true" />
              </span>
            </Link>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden h-10 w-full max-w-sm items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-ink sm:flex"
              aria-label="Cari transaksi, dompet, atau saham"
            >
              <Search className="size-4" aria-hidden="true" />
              <span className="truncate">Cari transaksi, dompet, saham...</span>
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex size-10 items-center justify-center rounded-xl border border-line bg-surface text-muted-foreground sm:hidden"
              aria-label="Cari transaksi, dompet, atau saham"
            >
              <Search className="size-5" aria-hidden="true" />
            </button>

            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <div className="hidden items-center gap-0.5 rounded-xl border border-line bg-surface p-1 lg:flex">
                <button
                  type="button"
                  onClick={() => shiftPeriod(-1)}
                  className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-2 hover:text-ink"
                  aria-label="Bulan sebelumnya"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setPeriod(currentYearMonth())}
                  className="h-8 rounded-lg px-2 text-xs font-medium text-ink transition-colors hover:bg-surface-2"
                  title="Kembali ke bulan ini"
                  aria-label={`Periode ${formatMonthYear(period.year, period.month)}. Kembali ke bulan ini`}
                >
                  {formatMonthYear(period.year, period.month)}
                </button>
                <button
                  type="button"
                  onClick={() => shiftPeriod(1)}
                  className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-2 hover:text-ink"
                  aria-label="Bulan berikutnya"
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </div>

              <Button
                type="button"
                size="sm"
                className="hidden h-10 rounded-xl px-3.5 sm:inline-flex"
                onClick={() => openTransactionDialog()}
              >
                <Plus className="size-4" aria-hidden="true" />
                Tambah
              </Button>

              <button
                type="button"
                onClick={togglePrivacy}
                aria-pressed={hideBalances}
                aria-label={hideBalances ? "Tampilkan nominal" : "Sembunyikan nominal"}
                title={hideBalances ? "Tampilkan nominal" : "Sembunyikan nominal"}
                className={cn(
                  "flex size-10 items-center justify-center rounded-xl border transition-colors",
                  hideBalances
                    ? "border-primary/40 bg-primary/15 text-primary"
                    : "border-line bg-surface text-muted-foreground hover:text-ink",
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
                onClick={() => setAlertsOpen(true)}
                className="relative flex size-10 items-center justify-center rounded-xl border border-line bg-surface text-muted-foreground transition-colors hover:text-ink"
                aria-label={`Notifikasi, ${alerts.length} peringatan`}
              >
                <Bell className="size-[18px]" aria-hidden="true" />
                {alerts.length > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-xs font-semibold text-white">
                    {alerts.length}
                  </span>
                ) : null}
              </button>

              <DropdownMenu>
                <DropdownMenuTrigger
                  className="flex size-10 items-center justify-center rounded-full border border-line bg-surface-2 text-xs font-semibold text-ink transition-colors hover:border-primary/50"
                  aria-label="Menu akun"
                >
                  {initialsOf(session.name)}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 border border-line bg-surface p-1">
                  <DropdownMenuLabel className="px-2 py-1.5">
                    <span className="block truncate text-sm font-medium text-ink">{session.name}</span>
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
          </header>

          <div className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-28 pt-5 sm:px-6 md:pb-8 lg:px-8">
            {!online ? (
              <div
                role="status"
                className="mb-4 flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-4 py-2.5 text-sm text-warning"
              >
                <WifiOff className="size-4 shrink-0" aria-hidden="true" />
                Koneksi terputus, data mungkin belum terbaru.
              </div>
            ) : null}

            {store.is_demo ? (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-blue/30 bg-brand-blue/10 px-4 py-2.5 text-xs sm:text-sm">
                <span className="flex items-center gap-2 text-ink">
                  <Info className="size-4 shrink-0 text-brand-blue" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold">Data contoh</strong>{" "}
                    <span className="text-muted-foreground">Semua angka di sini fiktif untuk demo.</span>
                  </span>
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-lg border-line bg-surface text-xs"
                  onClick={() => setClearDemoOpen(true)}
                >
                  Hapus data contoh
                </Button>
              </div>
            ) : null}

            <main id="konten-utama" className="space-y-6">
              {children}
            </main>
          </div>
        </div>
      </div>

      <nav
        aria-label="Navigasi bawah"
        className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 items-center border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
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
                "flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <Icon className="size-5" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => openTransactionDialog()}
            aria-label="Tambah transaksi"
            className="-mt-6 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-colors hover:bg-primary-hover"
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
                "flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <Icon className="size-5" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={cn(
            "flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium",
            NAV_ITEMS.slice(3).some((item) => isActivePath(pathname, item.href))
              ? "text-primary"
              : "text-muted-foreground",
          )}
          aria-label="Menu lainnya"
        >
          <DynamicIcon name="circle-ellipsis" className="size-5" />
          More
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
            <DialogDescription className="text-xs text-muted-foreground">
              Cari transaksi, dompet, atau saham di data Anda.
            </DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Contoh: kopi, BCA, BBCA"
            aria-label="Kata kunci pencarian"
            className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
          />
          <div className="max-h-[55vh] space-y-4 overflow-y-auto">
            {query.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Ketik minimal satu huruf. Hasil pencarian mencakup transaksi, nama dompet, dan kode saham.
              </p>
            ) : null}
            {noResults ? (
              <EmptyState
                title={`Tidak ada hasil untuk "${searchQuery.trim()}"`}
                description="Coba kata kunci lain seperti nama dompet atau kode saham."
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
            <DialogDescription className="text-xs text-muted-foreground">
              Peringatan dihitung otomatis dari data bulan berjalan.
            </DialogDescription>
          </DialogHeader>
          {alerts.length === 0 ? (
            <EmptyState
              icon={<CircleCheck className="size-5 text-primary" aria-hidden="true" />}
              title="Tidak ada peringatan"
              description="Belum ada lonjakan pengeluaran atau target yang mendekati tenggat."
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
            <SheetDescription className="text-xs text-muted-foreground">
              Semua modul CatatDuit dalam satu tempat.
            </SheetDescription>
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

      <ConfirmDialog
        open={clearDemoOpen}
        onOpenChange={setClearDemoOpen}
        title="Hapus data contoh?"
        description="Semua transaksi, dompet, aset, target, dan portofolio dari data contoh akan dihapus. Akun dan kategori bawaan tetap ada."
        confirmLabel="Hapus data contoh"
        onConfirm={() => {
          clearDemoData();
          toast.success("Data contoh dihapus.");
          router.push("/dashboard");
        }}
      />
    </div>
  );
}
