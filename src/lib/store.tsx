"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { GOOGLE_AUTH_ENABLED, REGISTRATION_ENABLED } from "./auth-flags";
import type {
  ActionResult,
  AiConversation,
  AiMessage,
  AppStore,
  Asset,
  AssetCategory,
  Budget,
  Category,
  GoldQuote,
  PaymentMethod,
  PortfolioTransaction,
  Profile,
  RemoteActionResult,
  Reminder,
  SavingGoal,
  StockPriceBar,
  Transaction,
  TransactionType,
  Wallet,
  WalletType,
  WorkspaceAcceptResult,
  WorkspaceInviteCreated,
  WorkspaceInvitePreview,
  YearMonth,
} from "./types";
import {
  addContributionAction,
  addValuationAction,
  addWatchlistAction,
  appendMessageAction,
  archiveCategoryAction,
  archiveGoalAction,
  archiveWalletAction,
  clearDemoDataAction,
  completeOnboardingAction,
  createConversationAction,
  createTelegramLinkCodeAction,
  deleteAssetAction,
  deleteBudgetAction,
  deleteCategoryAction,
  deleteConversationAction,
  deleteContributionAction,
  deleteDividendAction,
  deleteGoalAction,
  deletePortfolioTransactionAction,
  deleteReminderAction,
  deleteTransactionAction,
  deleteWalletAction,
  getPlanAction,
  getTelegramLinkCodeAction,
  importLocalStoreAction,
  loadDemoDataAction,
  loadRemoteStoreAction,
  removeWatchlistAction,
  saveAssetAction,
  saveBudgetAction,
  saveCategoryAction,
  saveDividendAction,
  saveGoalAction,
  savePortfolioTransactionAction,
  saveReminderAction,
  saveTransactionAction,
  saveWalletAction,
  setDefaultWalletAction,
  setWalletBalanceAction,
  setHideBalancesAction,
  setReminderActiveAction,
  syncGoldAssetValuationsAction,
  unlinkTelegramAction,
  updateProfileAction,
} from "@/app/actions/finance";
import {
  acceptWorkspaceInviteAction,
  approveWorkspaceTransactionAction,
  archiveWorkspaceAction,
  archiveWorkspaceCategoryAction,
  archiveWorkspaceWalletAction,
  createWorkspaceAction,
  createWorkspaceInviteAction,
  createWorkspaceTransactionAction,
  deleteWorkspaceCategoryAction,
  deleteWorkspaceTransactionAction,
  deleteWorkspaceWalletAction,
  previewWorkspaceInviteAction,
  rejectWorkspaceTransactionAction,
  removeWorkspaceMemberAction,
  revokeWorkspaceInviteAction,
  saveWorkspaceCategoryAction,
  saveWorkspaceWalletAction,
  setDefaultWorkspaceWalletAction,
  transferWorkspaceOwnershipAction,
  updateWorkspaceAction,
  updateWorkspaceMemberRoleAction,
  updateWorkspaceTransactionAction,
} from "@/app/actions/workspace";
import { mergeRemoteStore } from "./store-merge";
import { sanitizeImportStore } from "./supabase/finance-import";
import { createDefaultCategories, createDemoStore, createEmptyStore } from "./seed";
import { D, getNetWorthBreakdown, recalcWalletBalances, roundMoney } from "./finance";
import { calculatePortfolio, getPortfolioSnapshotToday, validatePortfolio } from "./portfolio";
import { currentYearMonth, datePart, dateToOccurredAt, formatRupiah, isFutureDate, todayISO } from "./format";
import {
  ASSET_CATEGORIES,
  isValidCurrency,
  isValidEmail,
  isValidLanguage,
  isValidHexColor,
  isValidPhone,
  isPositiveAmount,
  passwordIssue,
  transactionSchema,
  validateReceiptDataUrl,
  WALLET_TYPES,
  type AssetFormInput,
  type BudgetFormInput,
  type CategoryFormInput,
  type ContributionFormInput,
  type DividendFormInput,
  type GoalFormInput,
  type PortfolioTransactionFormInput,
  type ReminderFormInput,
  type TransactionFormInput,
  type WalletFormInput,
  type WorkspaceFormInput,
  type WorkspaceInviteFormInput,
  type WorkspaceTransactionFormInput,
  type WorkspaceWalletFormInput,
} from "./validation";
import { getSupabaseBrowserClient } from "./supabase/client";
import { featureMessage, getPlanEntitlements, hasCapacity, limitMessage, type PlanCode, type PlanEntitlements } from "./entitlements";
import { authCallbackUrl, mapAuthError, sessionFromUser, type AuthSessionLike } from "./supabase/auth";
import {
  createLocalPasswordCredential,
  defaultLocalAccountIterations,
  findLocalAccount,
  isLegacyPasswordCredential,
  localStoreKey,
  normalizeLocalEmail,
  readLocalAccounts,
  readLocalSession,
  verifyLocalPassword,
  writeLocalAccounts,
  writeLocalSession,
  type LocalAccount,
} from "./local-auth";

const STORE_KEY = "catatduit.store.v1";
const SUPABASE_AUTH_ENABLED = true;

export type AuthMode = "supabase" | "local";

export interface Session {
  name: string;
  email: string;
}

export interface QuoteUpdate {
  symbol: string;
  price: number;
  previous_close: number;
  fetched_at: string;
  source: "mock" | "provider";
}

export interface TelegramLinkCodeInfo {
  ok: boolean;
  error?: string;
  code?: string;
  deep_link?: string;
  expires_at?: string;
}

interface StoreContextValue {
  store: AppStore;
  ready: boolean;
  storeError: string | null;
  reloadStore: () => Promise<void>;
  refreshPlan: () => Promise<void>;
  session: Session | null;
  authReady: boolean;
  authMode: AuthMode;
  plan: PlanCode;
  entitlements: PlanEntitlements;
  period: YearMonth;
  setPeriod: (period: YearMonth) => void;
  shiftPeriod: (offset: number) => void;
  login: (email: string, password: string, captchaToken?: string) => Promise<ActionResult>;
  loginWithGoogle: (nextPath?: string) => Promise<ActionResult>;
  loginWithGoogleIdToken: (credential: string, captchaToken?: string) => Promise<ActionResult>;
  register: (name: string, email: string, password: string, phone?: string, captchaToken?: string) => Promise<ActionResult>;
  resendVerification: (email: string, captchaToken?: string) => Promise<ActionResult>;
  sendEmailVerification: (captchaToken?: string) => Promise<ActionResult>;
  verifyEmailOtp: (code: string) => Promise<ActionResult>;
  logout: () => Promise<void>;
  requestPasswordReset: (email: string, captchaToken?: string) => Promise<ActionResult>;
  resetPassword: (password: string, currentPassword?: string, accountEmail?: string, captchaToken?: string) => Promise<ActionResult>;
  updateProfile: (patch: Partial<Pick<Profile, "full_name" | "email" | "phone" | "currency" | "locale" | "avatar_url">>) => Promise<ActionResult>;
  setHideBalances: (value: boolean) => Promise<ActionResult>;
  togglePrivacy: () => Promise<ActionResult>;
  completeOnboarding: () => Promise<ActionResult>;
  loadDemoData: () => Promise<ActionResult>;
  clearDemoData: () => Promise<ActionResult>;
  importBackup: (raw: unknown) => Promise<ActionResult>;
  deleteAccount: () => Promise<ActionResult>;
  saveTransaction: (
    input: TransactionFormInput,
    options?: { id?: string; idempotencyKey?: string; allowNegative?: boolean },
  ) => Promise<ActionResult>;
  deleteTransaction: (id: string) => Promise<ActionResult>;
  saveWallet: (input: WalletFormInput, id?: string) => Promise<ActionResult>;
  setWalletBalance: (id: string, targetBalance: number) => Promise<ActionResult>;
  archiveWallet: (id: string, archived: boolean) => Promise<ActionResult>;
  deleteWallet: (id: string) => Promise<ActionResult>;
  setDefaultWallet: (id: string) => Promise<ActionResult>;
  saveCategory: (input: CategoryFormInput, id?: string) => Promise<ActionResult>;
  archiveCategory: (id: string, archived: boolean) => Promise<ActionResult>;
  deleteCategory: (id: string) => Promise<ActionResult>;
  saveAsset: (input: AssetFormInput, id?: string) => Promise<ActionResult>;
  addValuation: (assetId: string, value: number, valuedAt: string, note: string) => Promise<ActionResult>;
  deleteAsset: (id: string) => Promise<ActionResult>;
  saveGoal: (input: GoalFormInput, id?: string) => Promise<ActionResult>;
  archiveGoal: (id: string, archived: boolean) => Promise<ActionResult>;
  deleteGoal: (id: string) => Promise<ActionResult>;
  saveBudget: (input: BudgetFormInput, id?: string) => Promise<ActionResult>;
  deleteBudget: (id: string) => Promise<ActionResult>;
  saveReminder: (input: ReminderFormInput, id?: string) => Promise<ActionResult>;
  setReminderActive: (id: string, active: boolean) => Promise<ActionResult>;
  deleteReminder: (id: string) => Promise<ActionResult>;
  createTelegramLinkCode: () => Promise<TelegramLinkCodeInfo>;
  getTelegramLinkCode: () => Promise<TelegramLinkCodeInfo>;
  unlinkTelegram: () => Promise<ActionResult>;
  addContribution: (goalId: string, input: ContributionFormInput, id?: string) => Promise<ActionResult>;
  deleteContribution: (id: string) => Promise<ActionResult>;
  savePortfolioTransaction: (input: PortfolioTransactionFormInput, id?: string) => Promise<ActionResult>;
  deletePortfolioTransaction: (id: string) => Promise<ActionResult>;
  saveDividend: (input: DividendFormInput, id?: string) => Promise<ActionResult>;
  deleteDividend: (id: string) => Promise<ActionResult>;
  addWatchlist: (symbol: string, note: string) => Promise<ActionResult>;
  removeWatchlist: (id: string) => Promise<ActionResult>;
  applyQuotes: (quotes: QuoteUpdate[]) => void;
  applyGoldQuote: (quote: GoldQuote) => void;
  applyPriceHistory: (bars: StockPriceBar[]) => void;
  createConversation: (title: string) => Promise<string | null>;
  appendMessage: (
    conversationId: string,
    message: Omit<AiMessage, "id" | "created_at">,
  ) => Promise<string | null>;
  deleteConversation: (id: string) => Promise<ActionResult>;
  createWorkspace: (input: WorkspaceFormInput) => Promise<ActionResult>;
  updateWorkspace: (id: string, input: WorkspaceFormInput) => Promise<ActionResult>;
  archiveWorkspace: (id: string, archived: boolean) => Promise<ActionResult>;
  createWorkspaceInvite: (
    workspaceId: string,
    input: WorkspaceInviteFormInput,
  ) => Promise<WorkspaceInviteCreated>;
  revokeWorkspaceInvite: (id: string) => Promise<ActionResult>;
  previewWorkspaceInvite: (token: string) => Promise<WorkspaceInvitePreview>;
  acceptWorkspaceInvite: (token: string) => Promise<WorkspaceAcceptResult>;
  updateWorkspaceMemberRole: (
    workspaceId: string,
    userId: string,
    role: "admin" | "member" | "viewer",
  ) => Promise<ActionResult>;
  removeWorkspaceMember: (workspaceId: string, userId: string) => Promise<ActionResult>;
  transferWorkspaceOwnership: (workspaceId: string, newOwnerId: string) => Promise<ActionResult>;
  saveWorkspaceWallet: (
    workspaceId: string,
    input: WorkspaceWalletFormInput,
    id?: string,
  ) => Promise<ActionResult>;
  archiveWorkspaceWallet: (id: string, archived: boolean) => Promise<ActionResult>;
  deleteWorkspaceWallet: (id: string) => Promise<ActionResult>;
  setDefaultWorkspaceWallet: (id: string) => Promise<ActionResult>;
  saveWorkspaceCategory: (
    workspaceId: string,
    input: CategoryFormInput,
    id?: string,
  ) => Promise<ActionResult>;
  archiveWorkspaceCategory: (id: string, archived: boolean) => Promise<ActionResult>;
  deleteWorkspaceCategory: (id: string) => Promise<ActionResult>;
  createWorkspaceTransaction: (
    workspaceId: string,
    input: WorkspaceTransactionFormInput,
    options?: { idempotencyKey?: string },
  ) => Promise<ActionResult>;
  updateWorkspaceTransaction: (
    id: string,
    input: WorkspaceTransactionFormInput,
  ) => Promise<ActionResult>;
  deleteWorkspaceTransaction: (id: string) => Promise<ActionResult>;
  approveWorkspaceTransaction: (id: string) => Promise<ActionResult>;
  rejectWorkspaceTransaction: (id: string) => Promise<ActionResult>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const WORKSPACE_UNAVAILABLE: ActionResult = {
  ok: false,
  error: "Ruang bersama memerlukan koneksi cloud Supabase.",
};
const WORKSPACE_CONNECTION_ERROR = "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.";

function uid(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const PROFILE_CACHE_PREFIX = "pantauduit:profile-cache:";
const PROFILE_CACHE_REUSE_MS = 6 * 24 * 60 * 60 * 1000;

interface CachedProfile {
  full_name: string;
  avatar_url: string | null;
  cached_at: number;
}

function profileCacheKey(email: string): string {
  return `${PROFILE_CACHE_PREFIX}${encodeURIComponent(email.trim().toLowerCase())}`;
}

function avatarStoragePath(url: string | null | undefined): string | null {
  if (!url) return null;
  const marker = "/storage/v1/object/sign/avatars/";
  const index = url.indexOf(marker);
  if (index < 0) return null;
  return url.slice(index + marker.length).split("?")[0];
}

function readCachedProfile(email: string): CachedProfile | null {
  try {
    const raw = window.localStorage.getItem(profileCacheKey(email));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedProfile>;
    if (typeof parsed.cached_at !== "number" || typeof parsed.full_name !== "string") return null;
    return {
      full_name: parsed.full_name,
      avatar_url: typeof parsed.avatar_url === "string" ? parsed.avatar_url : null,
      cached_at: parsed.cached_at,
    };
  } catch {
    return null;
  }
}

function writeCachedProfile(email: string, snapshot: CachedProfile): void {
  try {
    window.localStorage.setItem(profileCacheKey(email), JSON.stringify(snapshot));
  } catch {
    // Cache profil opsional; abaikan bila storage penuh atau tidak tersedia.
  }
}

/**
 * Pakai ulang URL avatar bertanda tangan dari cache browser bila file storage-nya
 * masih sama. URL yang stabil membuat gambar tidak perlu diunduh ulang setiap refresh.
 */
function applyCachedAvatar(email: string, remote: AppStore): void {
  if (!email) return;
  const cached = readCachedProfile(email);
  const remoteAvatar = remote.profile.avatar_url ?? null;
  if (!cached) {
    writeCachedProfile(email, {
      full_name: remote.profile.full_name,
      avatar_url: remoteAvatar,
      cached_at: Date.now(),
    });
    return;
  }
  const cachedPath = avatarStoragePath(cached.avatar_url);
  const remotePath = avatarStoragePath(remoteAvatar);
  if (
    cached.avatar_url &&
    cachedPath &&
    remotePath &&
    cachedPath === remotePath &&
    Date.now() - cached.cached_at < PROFILE_CACHE_REUSE_MS
  ) {
    remote.profile.avatar_url = cached.avatar_url;
    writeCachedProfile(email, { ...cached, full_name: remote.profile.full_name });
    return;
  }
  writeCachedProfile(email, {
    full_name: remote.profile.full_name,
    avatar_url: remoteAvatar,
    cached_at: Date.now(),
  });
}

function normalizeStore(raw: unknown): AppStore | null {
  if (!raw || typeof raw !== "object") return null;
  const parsed = raw as Partial<AppStore>;
  if (!parsed.profile || !Array.isArray(parsed.wallets)) return null;
  const base = createEmptyStore();
  const storedStocks = parsed.stocks && parsed.stocks.length > 0 ? parsed.stocks : base.stocks;
  const knownSymbols = new Set(storedStocks.map((stock) => stock.symbol));
  const stocks = [...storedStocks, ...base.stocks.filter((stock) => !knownSymbols.has(stock.symbol))];
  const store: AppStore = {
    ...base,
    ...parsed,
    is_demo: parsed.is_demo ?? false,
    profile: { ...base.profile, ...parsed.profile },
    categories: Array.isArray(parsed.categories) && parsed.categories.length > 0 ? parsed.categories : createDefaultCategories(),
    wallets: parsed.wallets ?? [],
    transactions: parsed.transactions ?? [],
    assets: (parsed.assets ?? []).map((asset) => ({ ...asset, auto_valuation: asset.auto_valuation === true })),
    asset_valuations: parsed.asset_valuations ?? [],
    saving_goals: parsed.saving_goals ?? [],
    goal_contributions: parsed.goal_contributions ?? [],
    budgets: parsed.budgets ?? [],
    reminders: parsed.reminders ?? [],
    telegram_link: parsed.telegram_link ?? null,
    stocks,
    stock_price_history: parsed.stock_price_history ?? [],
    gold_price: parsed.gold_price ?? null,
    portfolio_transactions: parsed.portfolio_transactions ?? [],
    watchlist: parsed.watchlist ?? [],
    dividends: parsed.dividends ?? [],
    net_worth_snapshots: parsed.net_worth_snapshots ?? [],
    portfolio_snapshots: parsed.portfolio_snapshots ?? [],
    ai_conversations: parsed.ai_conversations ?? [],
    workspaces: parsed.workspaces ?? [],
    workspace_members: parsed.workspace_members ?? [],
    workspace_invites: parsed.workspace_invites ?? [],
    workspace_wallets: parsed.workspace_wallets ?? [],
    workspace_categories: parsed.workspace_categories ?? [],
    workspace_transactions: parsed.workspace_transactions ?? [],
  };
  recalcWalletBalances(store);
  return store;
}

function storeForAuthSession(current: AppStore, nextSession: AuthSessionLike): AppStore {
  const email = nextSession.email.trim().toLowerCase();
  if (current.profile.email.trim().toLowerCase() === email) {
    if (current.profile.full_name === nextSession.name) return current;
    const next = structuredClone(current);
    next.profile.full_name = nextSession.name;
    return next;
  }
  const fresh = createEmptyStore(nextSession.name || email.split("@")[0] || "Pengguna");
  fresh.profile.email = email;
  fresh.profile.onboarding_completed = false;
  return fresh;
}

function hasMeaningfulLocalData(store: AppStore): boolean {
  return (
    store.profile.onboarding_completed ||
    store.wallets.length > 0 ||
    store.transactions.length > 0 ||
    store.assets.length > 0 ||
    store.asset_valuations.length > 0 ||
    store.saving_goals.length > 0 ||
    store.goal_contributions.length > 0 ||
    store.budgets.length > 0 ||
    store.reminders.length > 0 ||
    store.portfolio_transactions.length > 0 ||
    store.watchlist.length > 0 ||
    store.dividends.length > 0 ||
    store.net_worth_snapshots.length > 0 ||
    store.portfolio_snapshots.length > 0 ||
    store.ai_conversations.length > 0
  );
}

function createLocalAccountStore(name: string, email: string): AppStore {
  const normalized = normalizeLocalEmail(email);
  const fresh = createEmptyStore(name || normalized.split("@")[0] || "Pengguna");
  fresh.profile.email = normalized;
  fresh.profile.onboarding_completed = false;
  return fresh;
}

function readLocalStore(email: string): AppStore | null {
  try {
    const raw = window.localStorage.getItem(localStoreKey(email));
    if (!raw) return null;
    return normalizeStore(JSON.parse(raw));
  } catch {
    return null;
  }
}

function migrateLegacyLocalStore(): void {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const parsed = normalizeStore(JSON.parse(raw));
    if (!parsed) {
      window.localStorage.removeItem(STORE_KEY);
      return;
    }
    const storedEmail = normalizeLocalEmail(parsed.profile.email);
    const isPlaceholder = !isValidEmail(storedEmail) || storedEmail === "pengguna@pantauduit.local";
    if (isPlaceholder || !hasMeaningfulLocalData(parsed)) {
      window.localStorage.removeItem(STORE_KEY);
      return;
    }
    const accounts = readLocalAccounts();
    const existingAccount = findLocalAccount(accounts, storedEmail);
    const fallbackName = storedEmail.split("@")[0] || "Pengguna";
    const account: LocalAccount = existingAccount ?? {
      email: storedEmail,
      name:
        parsed.profile.full_name && parsed.profile.full_name !== "Pengguna Baru"
          ? parsed.profile.full_name
          : fallbackName,
      salt: null,
      passwordHash: null,
      iterations: defaultLocalAccountIterations(),
      createdAt: new Date().toISOString(),
    };
    const targetKey = localStoreKey(storedEmail);
    if (window.localStorage.getItem(targetKey)) {
      if (!existingAccount) writeLocalAccounts([...accounts, account]);
      window.localStorage.removeItem(STORE_KEY);
      return;
    }
    // Hapus key lama lebih dulu agar migrasi store besar tidak menabrak kuota localStorage.
    window.localStorage.removeItem(STORE_KEY);
    try {
      if (!existingAccount) writeLocalAccounts([...accounts, account]);
      window.localStorage.setItem(targetKey, JSON.stringify(parsed));
    } catch (error) {
      try {
        window.localStorage.setItem(STORE_KEY, raw);
      } catch {
        // Data lama sudah tidak muat dipulihkan; biarkan alur login membuat sesi baru.
      }
      throw error;
    }
  } catch {
    // Biarkan data lama bila storage tidak dapat diakses; login tetap memakai akun yang ada.
  }
}

function syncGoalStatus(draft: AppStore, goalId: string): void {
  const goal = draft.saving_goals.find((item) => item.id === goalId);
  if (!goal || goal.status === "archived") return;
  const saved = draft.goal_contributions
    .filter((item) => item.goal_id === goalId)
    .reduce((sum, item) => sum.plus(D(item.amount)), D(0));
  goal.status = saved.gte(D(goal.target_amount)) ? "achieved" : "active";
}

function syncTodaySnapshots(draft: AppStore): void {
  const today = todayISO();
  const breakdown = getNetWorthBreakdown(draft);
  const netWorthRow = {
    snapshot_date: today,
    wallets_total: breakdown.wallets,
    assets_total: breakdown.assets,
    investments_total: breakdown.portfolio,
    net_worth: breakdown.total,
  };
  const existingNetWorth = draft.net_worth_snapshots.findIndex((row) => row.snapshot_date === today);
  if (existingNetWorth >= 0) draft.net_worth_snapshots[existingNetWorth] = netWorthRow;
  else if (draft.transactions.length > 0 || draft.assets.length > 0 || draft.portfolio_transactions.length > 0) {
    draft.net_worth_snapshots.push(netWorthRow);
  }

  const portfolioRow = getPortfolioSnapshotToday(draft);
  const existingPortfolio = draft.portfolio_snapshots.findIndex((row) => row.snapshot_date === today);
  if (existingPortfolio >= 0) draft.portfolio_snapshots[existingPortfolio] = portfolioRow;
  else if (draft.portfolio_transactions.length > 0) draft.portfolio_snapshots.push(portfolioRow);
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<AppStore>(() => createEmptyStore());
  const storeRef = useRef<AppStore>(store);
  const [ready, setReady] = useState(false);
  const [storeError, setStoreError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [plan, setPlan] = useState<PlanCode>("free");
  const entitlements = useMemo(() => getPlanEntitlements(plan), [plan]);
  const [period, setPeriodState] = useState<YearMonth>(() => currentYearMonth());
  const cloudLoadRef = useRef<string | null>(null);
  const goldSyncInflightRef = useRef(false);
  const lastGoldSyncRef = useRef<{ price: number; email: string | null } | null>(null);

  const applyAuthSession = useCallback((nextSession: AuthSessionLike | null) => {
    if (SUPABASE_AUTH_ENABLED) {
      setSession((prev) =>
        prev && nextSession && prev.email === nextSession.email && prev.name === nextSession.name
          ? prev
          : nextSession,
      );
      if (!nextSession) {
        const fresh = createEmptyStore();
        storeRef.current = fresh;
        setStore(fresh);
        cloudLoadRef.current = null;
        setStoreError(null);
        setPlan("free");
        setReady(true);
      } else if (storeRef.current.profile.email !== nextSession.email) {
        const cached = readCachedProfile(nextSession.email);
        if (cached) {
          const fresh = createEmptyStore();
          fresh.profile = {
            ...fresh.profile,
            full_name: cached.full_name || nextSession.name,
            email: nextSession.email,
            avatar_url: cached.avatar_url,
          };
          storeRef.current = fresh;
          setStore(fresh);
        }
      }
      setAuthReady(true);
      return;
    }
    setSession(nextSession);
    if (nextSession) {
      const synced = storeForAuthSession(storeRef.current, nextSession);
      if (synced !== storeRef.current) {
        storeRef.current = synced;
        setStore(synced);
      }
    }
    setAuthReady(true);
  }, []);

  useEffect(() => {
    if (SUPABASE_AUTH_ENABLED) {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        queueMicrotask(() => {
          setAuthReady(true);
          setReady(true);
        });
        return;
      }
      let active = true;
      const { data: listener } = supabase.auth.onAuthStateChange((_event, authSession) => {
        if (!active) return;
        applyAuthSession(sessionFromUser(authSession?.user ?? null));
      });
      void supabase.auth.getSession().then(({ data }) => {
        if (!active) return;
        applyAuthSession(sessionFromUser(data.session?.user ?? null));
      });
      return () => {
        active = false;
        listener.subscription.unsubscribe();
      };
    }

    let loaded = createEmptyStore();
    let loadedSession: Session | null = null;
    try {
      migrateLegacyLocalStore();
      const saved = readLocalSession();
      if (saved) {
        const account = findLocalAccount(readLocalAccounts(), saved.email);
        if (account) {
          const accountStore = readLocalStore(account.email) ?? createLocalAccountStore(account.name, account.email);
          accountStore.profile.email = account.email;
          loaded = accountStore;
          loadedSession = {
            name: accountStore.profile.full_name || account.name || account.email.split("@")[0] || "Pengguna",
            email: account.email,
          };
        } else {
          writeLocalSession(null);
        }
      }
    } catch {
      loaded = createEmptyStore();
      loadedSession = null;
    }
    storeRef.current = loaded;
    // Store lokal dibaca setelah mount agar hasil SSR dan klien tidak bentrok saat hidrasi.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStore(loaded);
    setSession(loadedSession);
    setPlan("free");
    setAuthReady(true);
    setReady(true);
  }, [applyAuthSession]);

  useEffect(() => {
    if (!SUPABASE_AUTH_ENABLED || !authReady) return;
    if (!session) return;
    if (cloudLoadRef.current === session.email) return;
    cloudLoadRef.current = session.email;
    const email = session.email;
    let cancelled = false;
    setReady(false);
    setStoreError(null);
    void (async () => {
      let result;
      let planResult: { ok: boolean; plan: PlanCode; error?: string };
      try {
        [result, planResult] = await Promise.all([
          loadRemoteStoreAction(),
          getPlanAction().catch(() => ({ ok: false, plan: "free" as PlanCode })),
        ]);
      } catch {
        result = { ok: false, error: "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi." };
        planResult = { ok: false, plan: "free" };
      }
      if (cancelled) return;
      if (!result.ok || !result.store) {
        cloudLoadRef.current = null;
        setStoreError(result.error ?? "Data cloud gagal dimuat.");
        return;
      }
      const merged = mergeRemoteStore(result.store, storeRef.current);
      applyCachedAvatar(email, merged);
      storeRef.current = merged;
      setStore(merged);
      setStoreError(null);
      setPlan(planResult.ok ? planResult.plan : "free");
      setReady(true);
    })();
    return () => {
      cancelled = true;
      if (cloudLoadRef.current === email) cloudLoadRef.current = null;
    };
  }, [session, authReady, reloadToken]);

  useEffect(() => {
    if (!ready || SUPABASE_AUTH_ENABLED) return;
    if (!session) return;
    try {
      window.localStorage.setItem(localStoreKey(session.email), JSON.stringify(store));
    } catch {
      toast.error("Penyimpanan browser penuh. Hapus lampiran besar atau data lama.");
    }
  }, [store, ready, session]);

  useEffect(() => {
    if (!authReady || SUPABASE_AUTH_ENABLED) return;
    try {
      writeLocalSession(session ? { name: session.name, email: session.email } : null);
    } catch {
      // Sesi tetap hidup di memori bila storage tidak tersedia.
    }
  }, [session, authReady]);

  const mutate = useCallback((updater: (draft: AppStore) => void): AppStore => {
    const draft = structuredClone(storeRef.current);
    updater(draft);
    storeRef.current = draft;
    setStore(draft);
    return draft;
  }, []);

  const applyRemoteStore = useCallback((remote: AppStore) => {
    const merged = mergeRemoteStore(remote, storeRef.current);
    applyCachedAvatar(merged.profile.email || storeRef.current.profile.email, merged);
    storeRef.current = merged;
    setStore(merged);
  }, []);

  useEffect(() => {
    if (!SUPABASE_AUTH_ENABLED || !authReady || !session || !ready) return;
    let lastSync = 0;
    let active = true;
    const syncFromCloud = () => {
      if (document.hidden) return;
      const now = Date.now();
      if (now - lastSync < 15_000) return;
      lastSync = now;
      void loadRemoteStoreAction()
        .then((result) => {
          if (!active || !result.ok || !result.store) return;
          applyCachedAvatar(session.email, result.store);
          applyRemoteStore(result.store);
        })
        .catch(() => undefined);
      void getPlanAction()
        .then((result) => {
          if (active && result.ok) setPlan(result.plan);
        })
        .catch(() => undefined);
    };
    const onVisibility = () => {
      if (!document.hidden) syncFromCloud();
    };
    window.addEventListener("focus", syncFromCloud);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      window.removeEventListener("focus", syncFromCloud);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [authReady, session, ready, applyRemoteStore]);

  const runRemote = useCallback(
    async (call: () => Promise<RemoteActionResult>): Promise<ActionResult> => {
      try {
        const result = await call();
        if (result.store) applyRemoteStore(result.store);
        return {
          ok: result.ok,
          error: result.error,
          code: result.code,
          message: result.message,
          id: result.id,
        };
      } catch {
        return { ok: false, error: "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi." };
      }
    },
    [applyRemoteStore],
  );

  const reloadStore = useCallback(async () => {
    if (!SUPABASE_AUTH_ENABLED) return;
    cloudLoadRef.current = null;
    setReloadToken((value) => value + 1);
  }, []);

  const refreshPlan = useCallback(async () => {
    if (!SUPABASE_AUTH_ENABLED) return;
    try {
      const result = await getPlanAction();
      if (result.ok) setPlan(result.plan);
    } catch {
      // Biarkan paket terakhir tetap dipakai bila server sedang tidak bisa dihubungi.
    }
  }, []);

  const setPeriod = useCallback((next: YearMonth) => {
    setPeriodState(next);
  }, []);

  const shiftPeriod = useCallback((offset: number) => {
    setPeriodState((prev) => {
      const date = new Date(prev.year, prev.month - 1 + offset, 1);
      return { year: date.getFullYear(), month: date.getMonth() + 1 };
    });
  }, []);

  const login = useCallback(async (email: string, password: string, captchaToken?: string): Promise<ActionResult> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) return { ok: false, error: "Format email tidak valid." };
    if (!password) return { ok: false, error: "Kata sandi wajib diisi." };

    if (SUPABASE_AUTH_ENABLED) {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { ok: false, error: "Layanan autentikasi belum tersedia." };
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
        options: captchaToken ? { captchaToken } : undefined,
      });
      if (error) return { ok: false, error: mapAuthError(error) };
      const nextSession = sessionFromUser(data.user);
      if (!nextSession) return { ok: false, error: mapAuthError(null) };
      applyAuthSession(nextSession);
      return { ok: true };
    }

    if (password.length < 8) return { ok: false, error: "Kata sandi minimal 8 karakter." };
    const accounts = readLocalAccounts();
    const account = findLocalAccount(accounts, cleanEmail);
    if (!account) {
      return {
        ok: false,
        error: "Akun tidak ditemukan di perangkat ini. Daftar terlebih dahulu atau hubungkan Supabase.",
      };
    }
    let activeAccount: LocalAccount = account;
    try {
      if (!account.passwordHash || !account.salt) {
        const credential = await createLocalPasswordCredential(password);
        activeAccount = { ...account, ...credential };
        writeLocalAccounts(accounts.map((item) => (item.email === account.email ? activeAccount : item)));
      } else {
        const matches = await verifyLocalPassword(password, {
          salt: account.salt,
          passwordHash: account.passwordHash,
          iterations: account.iterations,
          algorithm: account.algorithm,
          memorySize: account.memorySize,
          parallelism: account.parallelism,
        });
        if (!matches) return { ok: false, error: "Kata sandi salah." };
        if (isLegacyPasswordCredential(account)) {
          const credential = await createLocalPasswordCredential(password);
          activeAccount = { ...account, ...credential };
          writeLocalAccounts(accounts.map((item) => (item.email === account.email ? activeAccount : item)));
        }
      }
    } catch {
      return { ok: false, error: "Autentikasi lokal tidak tersedia di browser ini." };
    }
    const loaded = readLocalStore(cleanEmail) ?? createLocalAccountStore(activeAccount.name, cleanEmail);
    loaded.profile.email = cleanEmail;
    storeRef.current = loaded;
    setStore(loaded);
    setSession({
      name: loaded.profile.full_name || activeAccount.name || cleanEmail.split("@")[0] || "Pengguna",
      email: cleanEmail,
    });
    return { ok: true };
  }, [applyAuthSession]);

  const loginWithGoogle = useCallback(async (nextPath = "/dashboard"): Promise<ActionResult> => {
    if (!GOOGLE_AUTH_ENABLED) {
      return { ok: false, error: "Masuk dengan Google sedang dinonaktifkan." };
    }
    if (!SUPABASE_AUTH_ENABLED) {
      return { ok: false, error: "Masuk dengan Google belum tersedia di mode lokal." };
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return { ok: false, error: "Layanan autentikasi belum tersedia." };
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: authCallbackUrl(nextPath) },
      });
      if (error) return { ok: false, error: mapAuthError(error) };
      return { ok: true };
    } catch {
      return { ok: false, error: mapAuthError(null) };
    }
  }, []);

  const loginWithGoogleIdToken = useCallback(async (credential: string, captchaToken?: string): Promise<ActionResult> => {
    if (!GOOGLE_AUTH_ENABLED) {
      return { ok: false, error: "Masuk dengan Google sedang dinonaktifkan." };
    }
    if (!SUPABASE_AUTH_ENABLED) {
      return { ok: false, error: "Masuk dengan Google belum tersedia di mode lokal." };
    }
    const token = credential.trim();
    if (!token) return { ok: false, error: "Token Google tidak ditemukan. Coba lagi." };
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return { ok: false, error: "Layanan autentikasi belum tersedia." };
    try {
      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: "google",
        token,
        options: captchaToken ? { captchaToken } : undefined,
      });
      if (error) {
        const message = (error.message ?? "").toLowerCase();
        if (message.includes("audience")) {
          return { ok: false, error: "Client ID Google tidak cocok dengan provider Google di Supabase." };
        }
        if (message.includes("provider is not enabled") || message.includes("unsupported provider")) {
          return { ok: false, error: "Login Google belum diaktifkan di Supabase Authentication." };
        }
        return { ok: false, error: mapAuthError(error) };
      }
      const nextSession = sessionFromUser(data.user);
      if (!nextSession) return { ok: false, error: mapAuthError(null) };
      applyAuthSession(nextSession);
      return { ok: true };
    } catch {
      return { ok: false, error: mapAuthError(null) };
    }
  }, [applyAuthSession]);

  const register = useCallback(async (name: string, email: string, password: string, phone?: string, captchaToken?: string): Promise<ActionResult> => {
    if (!REGISTRATION_ENABLED) {
      return { ok: false, error: "Pendaftaran akun sedang ditutup." };
    }
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = (phone ?? "").trim();
    if (cleanName.length < 2) return { ok: false, error: "Nama minimal 2 karakter." };
    if (!isValidEmail(cleanEmail)) return { ok: false, error: "Format email tidak valid." };
    if (!cleanPhone) {
      return { ok: false, error: "Nomor telepon wajib diisi." };
    }
    if (!isValidPhone(cleanPhone, { required: true })) {
      return { ok: false, error: "Nomor telepon tidak valid. Gunakan 8–15 digit angka." };
    }
    const issue = passwordIssue(password);
    if (issue) return { ok: false, error: issue };

    if (SUPABASE_AUTH_ENABLED) {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { ok: false, error: "Layanan autentikasi belum tersedia." };
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { full_name: cleanName, ...(cleanPhone ? { phone: cleanPhone } : {}) },
          emailRedirectTo: authCallbackUrl("/onboarding"),
          ...(captchaToken ? { captchaToken } : {}),
        },
      });
      if (error) return { ok: false, error: mapAuthError(error) };
      const alreadyRegistered =
        Boolean(data.user) && Array.isArray(data.user?.identities) && data.user.identities.length === 0;
      if (alreadyRegistered) {
        return {
          ok: true,
          pending: true,
          message: "Jika email belum terdaftar, tautan verifikasi telah dikirim. Cek kotak masuk atau folder spam lalu buka tautan untuk mengaktifkan akun.",
        };
      }
      if (!data.session) {
        return {
          ok: true,
          pending: true,
          message: "Pendaftaran berhasil. Kami telah mengirim tautan verifikasi ke email Anda. Buka tautan tersebut untuk mengaktifkan akun sebelum masuk.",
        };
      }
      if (data.user && cleanPhone) {
        await supabase.from("profiles").update({ phone: cleanPhone }).eq("id", data.user.id).then(
          () => undefined,
          () => undefined,
        );
      }
      applyAuthSession(sessionFromUser(data.user) ?? { name: cleanName, email: cleanEmail });
      return { ok: true };
    }

    const accounts = readLocalAccounts();
    if (findLocalAccount(accounts, cleanEmail)) {
      return { ok: false, error: "Email sudah terdaftar di perangkat ini. Silakan masuk." };
    }
    try {
      const credential = await createLocalPasswordCredential(password);
      const account: LocalAccount = {
        email: cleanEmail,
        name: cleanName,
        ...credential,
        createdAt: new Date().toISOString(),
      };
      writeLocalAccounts([...accounts, account]);
    } catch {
      return { ok: false, error: "Akun lokal gagal disimpan di browser ini." };
    }
    const fresh = createLocalAccountStore(cleanName, cleanEmail);
    fresh.profile.phone = cleanPhone;
    storeRef.current = fresh;
    setStore(fresh);
    setSession({ name: cleanName, email: cleanEmail });
    return { ok: true };
  }, [applyAuthSession]);

  const resendVerification = useCallback(async (email: string, captchaToken?: string): Promise<ActionResult> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) return { ok: false, error: "Format email tidak valid." };
    if (!SUPABASE_AUTH_ENABLED) {
      return { ok: true, message: "Mode lokal tidak memerlukan verifikasi email." };
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return { ok: false, error: "Layanan autentikasi belum tersedia." };
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: cleanEmail,
      options: {
        emailRedirectTo: authCallbackUrl("/onboarding"),
        ...(captchaToken ? { captchaToken } : {}),
      },
    });
    if (error) return { ok: false, error: mapAuthError(error) };
    return { ok: true, message: "Email verifikasi telah dikirim ulang. Cek kotak masuk atau folder spam." };
  }, []);

  const sendEmailVerification = useCallback(async (captchaToken?: string): Promise<ActionResult> => {
    if (!SUPABASE_AUTH_ENABLED) {
      return { ok: true, message: "Mode lokal tidak memerlukan verifikasi email." };
    }
    const email = session?.email ?? storeRef.current.profile.email;
    if (!email) return { ok: false, error: "Email akun tidak ditemukan." };
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return { ok: false, error: "Layanan autentikasi belum tersedia." };
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: authCallbackUrl("/verify-email"),
        ...(captchaToken ? { captchaToken } : {}),
      },
    });
    if (error) return { ok: false, error: mapAuthError(error) };
    return {
      ok: true,
      message: "Kode verifikasi telah dikirim. Cek kotak masuk atau folder spam.",
    };
  }, [session]);

  const verifyEmailOtp = useCallback(async (code: string): Promise<ActionResult> => {
    if (!SUPABASE_AUTH_ENABLED) {
      return { ok: true, message: "Mode lokal tidak memerlukan verifikasi email." };
    }
    const email = session?.email ?? storeRef.current.profile.email;
    if (!email) return { ok: false, error: "Email akun tidak ditemukan." };
    const token = code.replace(/\D/g, "").trim();
    if (token.length < 6 || token.length > 10) {
      return { ok: false, error: "Masukkan kode OTP yang lengkap." };
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return { ok: false, error: "Layanan autentikasi belum tersedia." };
    const { data, error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
    if (error) {
      const errorCode = error.code ?? "";
      const message = (error.message ?? "").toLowerCase();
      if (
        errorCode === "otp_expired" ||
        errorCode === "invalid_otp" ||
        message.includes("expired") ||
        message.includes("invalid")
      ) {
        return { ok: false, error: "Kode OTP salah atau sudah kedaluwarsa. Coba lagi atau kirim kode baru." };
      }
      return { ok: false, error: mapAuthError(error) };
    }
    const verifiedUserId = data.user?.id ?? data.session?.user?.id;
    if (!verifiedUserId) {
      return { ok: false, error: "Verifikasi gagal. Coba kirim ulang kode OTP." };
    }
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ email_verified_at: new Date().toISOString() })
      .eq("id", verifiedUserId);
    if (updateError) {
      return { ok: false, error: "Email terverifikasi, tetapi status akun gagal diperbarui. Muat ulang halaman lalu coba lagi." };
    }
    const remote = await loadRemoteStoreAction();
    if (remote.ok && remote.store) applyRemoteStore(remote.store);
    return { ok: true, message: "Email berhasil diverifikasi." };
  }, [session, applyRemoteStore]);

  const logout = useCallback(async () => {
    if (SUPABASE_AUTH_ENABLED) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        try {
          await supabase.auth.signOut();
        } catch {
          // Sesi lokal tetap dibersihkan meski permintaan ke server gagal.
        }
      }
      applyAuthSession(null);
      setPeriodState(currentYearMonth());
      return;
    }
    const fresh = createEmptyStore();
    storeRef.current = fresh;
    setStore(fresh);
    setSession(null);
    setPeriodState(currentYearMonth());
  }, [applyAuthSession]);

  const requestPasswordReset = useCallback(async (email: string, captchaToken?: string): Promise<ActionResult> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) return { ok: false, error: "Format email tidak valid." };
    if (SUPABASE_AUTH_ENABLED) {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { ok: false, error: "Layanan autentikasi belum tersedia." };
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: authCallbackUrl(),
        ...(captchaToken ? { captchaToken } : {}),
      });
      if (error) return { ok: false, error: mapAuthError(error) };
      try {
        const secure = window.location.protocol === "https:" ? "; secure" : "";
        document.cookie = `pd_recovery=1; path=/; max-age=900; samesite=lax${secure}`;
      } catch {
        // Cookie hanya penanda alur reset; abaikan bila browser menolak.
      }
      return {
        ok: true,
        message: "Tautan reset kata sandi telah dikirim ke email Anda. Cek kotak masuk atau folder spam.",
      };
    }
    return {
      ok: true,
      message: "Mode lokal: atur ulang kata sandi langsung di perangkat ini.",
    };
  }, []);

  const resetPassword = useCallback(
    async (password: string, currentPassword?: string, accountEmail?: string, captchaToken?: string): Promise<ActionResult> => {
      const issue = passwordIssue(password);
      if (issue) return { ok: false, error: issue };
      if (SUPABASE_AUTH_ENABLED) {
        const supabase = getSupabaseBrowserClient();
        if (!supabase) return { ok: false, error: "Layanan autentikasi belum tersedia." };
        if (currentPassword !== undefined) {
          const { data: userData, error: userError } = await supabase.auth.getUser();
          const email = userData.user?.email;
          if (userError || !email) return { ok: false, error: "Sesi Anda sudah berakhir. Silakan masuk kembali." };
          const { error: verifyError } = await supabase.auth.signInWithPassword({
            email,
            password: currentPassword,
            options: captchaToken ? { captchaToken } : undefined,
          });
          if (verifyError) {
            const verifyMessage = verifyError.message.toLowerCase();
            if (verifyError.code === "invalid_credentials" || verifyMessage.includes("invalid login credentials")) {
              return { ok: false, error: "Kata sandi saat ini salah." };
            }
            return { ok: false, error: mapAuthError(verifyError) };
          }
        }
        const { error } = await supabase.auth.updateUser({ password });
        if (error) return { ok: false, error: mapAuthError(error) };
        return { ok: true, message: "Kata sandi berhasil diperbarui." };
      }

      const targetEmail = normalizeLocalEmail(currentPassword !== undefined ? session?.email ?? "" : accountEmail ?? "");
      if (!targetEmail || !isValidEmail(targetEmail)) {
        return { ok: false, error: "Email akun wajib diisi." };
      }
      const accounts = readLocalAccounts();
      const account = findLocalAccount(accounts, targetEmail);
      if (!account) {
        return { ok: false, error: "Akun tidak ditemukan di perangkat ini." };
      }
      if (currentPassword !== undefined) {
        if (!account.salt || !account.passwordHash) {
          return { ok: false, error: "Kata sandi saat ini belum dapat diverifikasi di perangkat ini." };
        }
        const matches = await verifyLocalPassword(currentPassword, {
          salt: account.salt,
          passwordHash: account.passwordHash,
          iterations: account.iterations,
          algorithm: account.algorithm,
          memorySize: account.memorySize,
          parallelism: account.parallelism,
        });
        if (!matches) return { ok: false, error: "Kata sandi saat ini salah." };
      }
      try {
        const credential = await createLocalPasswordCredential(password);
        const updated: LocalAccount = { ...account, ...credential };
        writeLocalAccounts(accounts.map((item) => (item.email === account.email ? updated : item)));
      } catch {
        return { ok: false, error: "Kata sandi gagal disimpan di browser ini." };
      }
      return { ok: true, message: "Kata sandi berhasil diperbarui." };
    },
    [session],
  );

  const updateProfile = useCallback(
    async (patch: Partial<Pick<Profile, "full_name" | "email" | "phone" | "currency" | "locale" | "avatar_url">>): Promise<ActionResult> => {
      if (patch.full_name !== undefined) {
        const clean = patch.full_name.trim();
        if (clean.length < 2) return { ok: false, error: "Nama minimal 2 karakter." };
        if (clean.length > 60) return { ok: false, error: "Nama maksimal 60 karakter." };
      }
      if (patch.phone !== undefined) {
        const cleanPhone = patch.phone.trim();
        if (!cleanPhone) return { ok: false, error: "Nomor telepon wajib diisi." };
        if (!isValidPhone(cleanPhone, { required: true })) {
          return { ok: false, error: "Nomor telepon tidak valid. Gunakan 8–15 digit angka." };
        }
      }
      if (patch.currency !== undefined && !isValidCurrency(patch.currency)) {
        return { ok: false, error: "Mata uang tidak didukung." };
      }
      if (patch.locale !== undefined && !isValidLanguage(patch.locale)) {
        return { ok: false, error: "Bahasa tidak didukung." };
      }
      if (SUPABASE_AUTH_ENABLED) {
        const previousStore = storeRef.current;
        const previousSession = session;
        mutate((draft) => {
          if (patch.full_name !== undefined) draft.profile.full_name = patch.full_name.trim();
          if (patch.phone !== undefined) draft.profile.phone = patch.phone.trim();
          if (patch.currency !== undefined) draft.profile.currency = patch.currency;
          if (patch.locale !== undefined) draft.profile.locale = patch.locale;
          if (patch.avatar_url !== undefined) draft.profile.avatar_url = patch.avatar_url;
        });
        if (patch.full_name !== undefined && session) {
          setSession({ ...session, name: patch.full_name.trim() });
        }
        const result = await runRemote(() =>
          updateProfileAction({
            full_name: patch.full_name,
            phone: patch.phone,
            currency: patch.currency,
            locale: patch.locale,
            avatar_url: patch.avatar_url,
          }),
        );
        if (!result.ok) {
          storeRef.current = previousStore;
          setStore(previousStore);
          setSession(previousSession);
        }
        return result;
      }
      if (patch.email !== undefined && !isValidEmail(patch.email)) {
        return { ok: false, error: "Format email tidak valid." };
      }
      mutate((draft) => {
        if (patch.full_name !== undefined) draft.profile.full_name = patch.full_name.trim();
        if (patch.email !== undefined) draft.profile.email = patch.email.trim().toLowerCase();
        if (patch.phone !== undefined) draft.profile.phone = patch.phone.trim();
        if (patch.currency !== undefined) draft.profile.currency = patch.currency;
        if (patch.locale !== undefined) draft.profile.locale = patch.locale;
        if (patch.avatar_url !== undefined) draft.profile.avatar_url = patch.avatar_url;
      });
      if (patch.full_name !== undefined) {
        const cleanName = patch.full_name.trim();
        try {
          const email = normalizeLocalEmail(session?.email ?? patch.email ?? "");
          const accounts = readLocalAccounts();
          const account = findLocalAccount(accounts, email);
          if (account) {
            writeLocalAccounts(accounts.map((item) => (item.email === account.email ? { ...item, name: cleanName } : item)));
          }
        } catch {
          // Perubahan nama tetap tersimpan di store akun walau registry gagal diperbarui.
        }
        if (session) setSession({ ...session, name: cleanName });
      }
      return { ok: true, message: "Profil diperbarui." };
    },
    [mutate, session, runRemote],
  );

  const setHideBalances = useCallback(
    async (value: boolean): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) {
        const previous = storeRef.current.profile.hide_balances;
        if (previous === value) return { ok: true };
        mutate((draft) => {
          draft.profile.hide_balances = value;
        });
        const result = await runRemote(() => setHideBalancesAction(value));
        if (!result.ok) {
          mutate((draft) => {
            draft.profile.hide_balances = previous;
          });
          toast.error(result.error ?? "Mode privasi gagal disimpan.");
        }
        return result;
      }
      mutate((draft) => {
        draft.profile.hide_balances = value;
      });
      return { ok: true };
    },
    [mutate, runRemote],
  );

  const togglePrivacy = useCallback(async (): Promise<ActionResult> => {
    if (SUPABASE_AUTH_ENABLED) {
      const previous = storeRef.current.profile.hide_balances;
      const next = !previous;
      mutate((draft) => {
        draft.profile.hide_balances = next;
      });
      const result = await runRemote(() => setHideBalancesAction(next));
      if (!result.ok) {
        mutate((draft) => {
          draft.profile.hide_balances = previous;
        });
        toast.error(result.error ?? "Mode privasi gagal disimpan.");
      }
      return result;
    }
    mutate((draft) => {
      draft.profile.hide_balances = !draft.profile.hide_balances;
    });
    return { ok: true };
  }, [mutate, runRemote]);

  const completeOnboarding = useCallback(async (): Promise<ActionResult> => {
    if (SUPABASE_AUTH_ENABLED) {
      return runRemote(() => completeOnboardingAction());
    }
    mutate((draft) => {
      draft.profile.onboarding_completed = true;
    });
    return { ok: true };
  }, [mutate, runRemote]);

  const loadDemoData = useCallback(async (): Promise<ActionResult> => {
    if (SUPABASE_AUTH_ENABLED) {
      return runRemote(() => loadDemoDataAction());
    }
    const demo = createDemoStore();
    const current = storeRef.current;
    demo.profile = {
      ...demo.profile,
      id: current.profile.id,
      full_name: current.profile.full_name && current.profile.full_name !== "Pengguna Baru" ? current.profile.full_name : demo.profile.full_name,
      email: current.profile.email || demo.profile.email,
      hide_balances: current.profile.hide_balances,
      onboarding_completed: true,
    };
    storeRef.current = demo;
    setStore(demo);
    setSession((prev) => prev ?? { name: demo.profile.full_name, email: demo.profile.email });
    return { ok: true, message: "Data contoh dimuat." };
  }, [runRemote]);

  const clearDemoData = useCallback(async (): Promise<ActionResult> => {
    if (SUPABASE_AUTH_ENABLED) {
      return runRemote(() => clearDemoDataAction());
    }
    const current = storeRef.current;
    const fresh = createEmptyStore(current.profile.full_name);
    fresh.profile = { ...current.profile, onboarding_completed: true };
    fresh.is_demo = false;
    storeRef.current = fresh;
    setStore(fresh);
    return { ok: true, message: "Data contoh dihapus." };
  }, [runRemote]);

  const importBackup = useCallback(
    async (raw: unknown): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) {
        return runRemote(() => importLocalStoreAction(raw, { replace: true }));
      }
      const sanitized = sanitizeImportStore(raw);
      if (!sanitized) return { ok: false, error: "File backup tidak dapat dibaca." };
      mutate((next) => {
        Object.assign(next, sanitized);
      });
      return { ok: true, message: "Data backup berhasil diimpor." };
    },
    [mutate, runRemote],
  );

  const deleteAccount = useCallback(async (): Promise<ActionResult> => {
    if (SUPABASE_AUTH_ENABLED) {
      try {
        const response = await fetch("/api/account/delete", { method: "POST" });
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        if (!response.ok) {
          return { ok: false, error: payload?.error ?? "Akun gagal dihapus." };
        }
      } catch {
        return { ok: false, error: "Tidak dapat terhubung ke server. Coba lagi." };
      }
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        try {
          await supabase.auth.signOut();
        } catch {
          // Akun sudah dihapus di server; sesi lokal tetap dibersihkan.
        }
      }
    } else {
      try {
        const email = normalizeLocalEmail(session?.email ?? storeRef.current.profile.email);
        if (email && isValidEmail(email)) {
          const accounts = readLocalAccounts();
          writeLocalAccounts(accounts.filter((account) => account.email !== email));
          window.localStorage.removeItem(localStoreKey(email));
        }
        window.localStorage.removeItem(STORE_KEY);
      } catch {
        // Data di memori tetap dibersihkan walau storage tidak dapat diakses.
      }
    }
    const fresh = createEmptyStore("Pengguna Baru");
    cloudLoadRef.current = null;
    lastGoldSyncRef.current = null;
    setStoreError(null);
    storeRef.current = fresh;
    setStore(fresh);
    setSession(null);
    setAuthReady(true);
    setReady(true);
    setPeriodState(currentYearMonth());
    return {
      ok: true,
      message: SUPABASE_AUTH_ENABLED ? "Akun dan seluruh data Anda telah dihapus." : "Akun dan seluruh data lokal dihapus.",
    };
  }, [session]);

  const saveTransaction = useCallback<StoreContextValue["saveTransaction"]>(
    async (input, options) => {
      if (SUPABASE_AUTH_ENABLED) {
        return runRemote(() => saveTransactionAction(input, options));
      }
      const parsed = transactionSchema.safeParse(input);
      if (!parsed.success) {
        return { ok: false, error: parsed.error.issues[0]?.message ?? "Data transaksi tidak valid." };
      }
      const data = parsed.data;
      if (isFutureDate(data.date)) return { ok: false, error: "Tanggal tidak boleh di masa depan." };
      const amount = roundMoney(D(data.amount));
      if (!isPositiveAmount(amount)) return { ok: false, error: "Nominal harus lebih dari 0." };

      const draft = storeRef.current;
      const wallet = draft.wallets.find((item) => item.id === data.wallet_id);
      if (!wallet) return { ok: false, error: "Dompet tidak ditemukan." };
      if (wallet.is_archived) return { ok: false, error: `Dompet ${wallet.name} sudah diarsipkan.` };

      let categoryId: string | null = null;
      let toWalletId: string | null = null;
      if (data.type === "transfer") {
        const target = draft.wallets.find((item) => item.id === data.to_wallet_id);
        if (!target) return { ok: false, error: "Dompet tujuan tidak ditemukan." };
        if (target.id === wallet.id) return { ok: false, error: "Dompet tujuan tidak boleh sama dengan dompet asal." };
        if (target.is_archived) return { ok: false, error: `Dompet tujuan ${target.name} sudah diarsipkan.` };
        toWalletId = target.id;
      } else {
        const category = draft.categories.find((item) => item.id === data.category_id);
        if (!category) return { ok: false, error: "Kategori tidak ditemukan." };
        if (category.type !== data.type) return { ok: false, error: "Kategori tidak sesuai dengan jenis transaksi." };
        if (category.is_archived) return { ok: false, error: `Kategori ${category.name} sudah diarsipkan.` };
        categoryId = category.id;
      }

      if (data.receipt_data_url) {
        const receiptError = validateReceiptDataUrl(data.receipt_data_url);
        if (receiptError) return { ok: false, error: receiptError };
      }

      if (options?.idempotencyKey && !options.id) {
        const existing = draft.transactions.find((tx) => tx.idempotency_key === options.idempotencyKey);
        if (existing) return { ok: true, id: existing.id, message: "Transaksi sudah tersimpan." };
      }

      const old = options?.id ? draft.transactions.find((tx) => tx.id === options.id) : undefined;
      if (options?.id && !old) return { ok: false, error: "Transaksi tidak ditemukan." };

      if (data.type !== "income") {
        let available = D(wallet.current_balance);
        if (old && old.wallet_id === wallet.id) {
          if (old.type === "income") available = available.minus(D(old.amount));
          else available = available.plus(D(old.amount));
        }
        if (available.lt(amount) && !options?.allowNegative) {
          return {
            ok: false,
            code: "insufficient_balance",
            error: `Saldo ${wallet.name} tidak cukup. Tersedia ${formatRupiah(available.toNumber())}.`,
          };
        }
      }

      const id = old?.id ?? uid("tx");
      const nextTx: Transaction = {
        id,
        type: data.type,
        amount,
        occurred_at: dateToOccurredAt(data.date),
        category_id: categoryId,
        wallet_id: wallet.id,
        to_wallet_id: toWalletId,
        description: data.description.trim(),
        payment_method: data.payment_method,
        receipt_data_url: data.receipt_data_url ?? null,
        receipt_name: data.receipt_name ?? null,
        idempotency_key: old?.idempotency_key ?? options?.idempotencyKey ?? null,
        created_at: old?.created_at ?? new Date().toISOString(),
      };

      mutate((next) => {
        if (old) {
          const index = next.transactions.findIndex((tx) => tx.id === id);
          next.transactions[index] = nextTx;
        } else {
          next.transactions.push(nextTx);
        }
        recalcWalletBalances(next);
        syncTodaySnapshots(next);
      });

      return { ok: true, id, message: old ? "Transaksi diperbarui." : "Transaksi disimpan." };
    },
    [mutate, runRemote],
  );

  const deleteTransaction = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => deleteTransactionAction(id));
      if (!storeRef.current.transactions.some((tx) => tx.id === id)) {
        return { ok: false, error: "Transaksi tidak ditemukan." };
      }
      mutate((draft) => {
        draft.transactions = draft.transactions.filter((tx) => tx.id !== id);
        recalcWalletBalances(draft);
        syncTodaySnapshots(draft);
      });
      return { ok: true, message: "Transaksi dihapus." };
    },
    [mutate, runRemote],
  );

  const saveWallet = useCallback(
    async (input: WalletFormInput, id?: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => saveWalletAction(input, id));
      if (!id) {
        const activeCount = storeRef.current.wallets.filter((wallet) => !wallet.is_archived).length;
        if (!hasCapacity(activeCount, entitlements.maxWallets)) {
          return { ok: false, error: limitMessage(entitlements, "dompet aktif", entitlements.maxWallets) };
        }
      }
      const name = input.name.trim();
      if (name.length < 1) return { ok: false, error: "Nama dompet wajib diisi." };
      if (name.length > 60) return { ok: false, error: "Nama dompet maksimal 60 karakter." };
      if (!(WALLET_TYPES as readonly string[]).includes(input.type)) return { ok: false, error: "Jenis dompet tidak valid." };
      if (!Number.isFinite(input.initial_balance) || input.initial_balance < 0) {
        return { ok: false, error: "Saldo awal tidak boleh negatif." };
      }
      if (!isValidHexColor(input.color)) return { ok: false, error: "Warna dompet tidak valid." };
      const draft = storeRef.current;
      const duplicate = draft.wallets.some(
        (wallet) => wallet.id !== id && wallet.name.toLowerCase() === name.toLowerCase() && !wallet.is_archived,
      );
      if (duplicate) return { ok: false, error: "Nama dompet sudah dipakai." };
      if (id && !draft.wallets.some((wallet) => wallet.id === id)) return { ok: false, error: "Dompet tidak ditemukan." };

      const walletId = id ?? uid("wallet");
      mutate((next) => {
        if (id) {
          const wallet = next.wallets.find((item) => item.id === id);
          if (!wallet) return;
          wallet.name = name;
          wallet.type = input.type;
          wallet.institution = input.institution?.trim() || undefined;
          wallet.initial_balance = roundMoney(D(input.initial_balance));
          wallet.color = input.color;
          wallet.icon = input.icon;
          recalcWalletBalances(next);
        } else {
          const wallet: Wallet = {
            id: walletId,
            name,
            type: input.type,
            institution: input.institution?.trim() || undefined,
            initial_balance: roundMoney(D(input.initial_balance)),
            current_balance: roundMoney(D(input.initial_balance)),
            currency: "IDR",
            color: input.color,
            icon: input.icon,
            is_default: next.wallets.filter((item) => !item.is_archived).length === 0,
            is_archived: false,
            created_at: new Date().toISOString(),
          };
          next.wallets.push(wallet);
        }
        syncTodaySnapshots(next);
      });
      return { ok: true, id: walletId, message: id ? "Dompet diperbarui." : "Dompet ditambahkan." };
    },
    [entitlements, mutate, runRemote],
  );

  const setWalletBalance = useCallback(
    async (id: string, targetBalance: number): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => setWalletBalanceAction(id, targetBalance));
      if (!Number.isFinite(targetBalance) || targetBalance < 0) {
        return { ok: false, error: "Saldo dompet tidak valid." };
      }
      const draft = storeRef.current;
      const wallet = draft.wallets.find((item) => item.id === id);
      if (!wallet) return { ok: false, error: "Dompet tidak ditemukan." };
      const target = roundMoney(D(targetBalance));
      const delta = D(target).minus(D(wallet.current_balance));
      mutate((next) => {
        const targetWallet = next.wallets.find((item) => item.id === id);
        if (!targetWallet) return;
        targetWallet.balance_adjustment = roundMoney(D(targetWallet.balance_adjustment ?? 0).plus(delta));
        recalcWalletBalances(next);
        syncTodaySnapshots(next);
      });
      return { ok: true, id, message: "Saldo dompet diperbarui." };
    },
    [mutate, runRemote],
  );

  const archiveWallet = useCallback(
    async (id: string, archived: boolean): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => archiveWalletAction(id, archived));
      const draft = storeRef.current;
      const wallet = draft.wallets.find((item) => item.id === id);
      if (!wallet) return { ok: false, error: "Dompet tidak ditemukan." };
      if (!archived && wallet.is_archived) {
        const activeCount = draft.wallets.filter((item) => !item.is_archived).length;
        if (!hasCapacity(activeCount, entitlements.maxWallets)) {
          return { ok: false, error: limitMessage(entitlements, "dompet aktif", entitlements.maxWallets) };
        }
      }
      if (archived && !wallet.is_archived) {
        const activeCount = draft.wallets.filter((item) => !item.is_archived).length;
        if (activeCount <= 1) return { ok: false, error: "Minimal harus ada satu dompet aktif." };
        if (wallet.is_default) {
          return { ok: false, error: "Pilih dompet default lain sebelum mengarsipkan dompet default." };
        }
      }
      mutate((next) => {
        const target = next.wallets.find((item) => item.id === id);
        if (!target) return;
        target.is_archived = archived;
        if (archived && target.is_default) {
          target.is_default = false;
          const replacement = next.wallets.find((item) => !item.is_archived);
          if (replacement) replacement.is_default = true;
        } else if (!archived && !next.wallets.some((item) => item.is_default && !item.is_archived)) {
          target.is_default = true;
        }
        syncTodaySnapshots(next);
      });
      return { ok: true, message: archived ? "Dompet diarsipkan." : "Dompet diaktifkan kembali." };
    },
    [entitlements, mutate, runRemote],
  );

  const deleteWallet = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => deleteWalletAction(id));
      const draft = storeRef.current;
      const wallet = draft.wallets.find((item) => item.id === id);
      if (!wallet) return { ok: false, error: "Dompet tidak ditemukan." };
      const used = draft.transactions.some((tx) => tx.wallet_id === id || tx.to_wallet_id === id);
      if (used) {
        return { ok: false, error: `Dompet ${wallet.name} punya riwayat transaksi. Arsipkan saja agar riwayat tetap utuh.` };
      }
      mutate((next) => {
        next.wallets = next.wallets.filter((item) => item.id !== id);
        if (wallet.is_default) {
          const replacement = next.wallets.find((item) => !item.is_archived) ?? next.wallets[0];
          if (replacement) replacement.is_default = true;
        }
        syncTodaySnapshots(next);
      });
      return { ok: true, message: "Dompet dihapus." };
    },
    [mutate, runRemote],
  );

  const setDefaultWallet = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => setDefaultWalletAction(id));
      const draft = storeRef.current;
      const wallet = draft.wallets.find((item) => item.id === id);
      if (!wallet) return { ok: false, error: "Dompet tidak ditemukan." };
      if (wallet.is_archived) return { ok: false, error: "Dompet arsip tidak bisa dijadikan default." };
      mutate((next) => {
        next.wallets.forEach((item) => {
          item.is_default = item.id === id;
        });
      });
      return { ok: true, message: `${wallet.name} jadi dompet default.` };
    },
    [mutate, runRemote],
  );

  const saveCategory = useCallback(
    async (input: CategoryFormInput, id?: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => saveCategoryAction(input, id));
      const name = input.name.trim();
      if (name.length < 1) return { ok: false, error: "Nama kategori wajib diisi." };
      if (name.length > 40) return { ok: false, error: "Nama kategori maksimal 40 karakter." };
      if (!isValidHexColor(input.color)) return { ok: false, error: "Warna kategori tidak valid." };
      const draft = storeRef.current;
      const duplicate = draft.categories.some(
        (cat) =>
          cat.id !== id &&
          !cat.is_archived &&
          cat.type === input.type &&
          cat.name.toLowerCase() === name.toLowerCase(),
      );
      if (duplicate) return { ok: false, error: "Kategori dengan nama itu sudah ada." };
      if (id && !draft.categories.some((cat) => cat.id === id)) return { ok: false, error: "Kategori tidak ditemukan." };

      const categoryId = id ?? uid("cat");
      mutate((next) => {
        if (id) {
          const category = next.categories.find((cat) => cat.id === id);
          if (!category) return;
          category.name = name;
          category.color = input.color;
          category.icon = input.icon;
        } else {
          const category: Category = {
            id: categoryId,
            name,
            type: input.type,
            icon: input.icon,
            color: input.color,
            is_default: false,
            is_archived: false,
            sort_order: next.categories.length,
          };
          next.categories.push(category);
        }
      });
      return { ok: true, id: categoryId, message: id ? "Kategori diperbarui." : "Kategori ditambahkan." };
    },
    [mutate, runRemote],
  );

  const archiveCategory = useCallback(
    async (id: string, archived: boolean): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => archiveCategoryAction(id, archived));
      if (!storeRef.current.categories.some((cat) => cat.id === id)) {
        return { ok: false, error: "Kategori tidak ditemukan." };
      }
      mutate((next) => {
        const category = next.categories.find((cat) => cat.id === id);
        if (category) category.is_archived = archived;
      });
      return { ok: true, message: archived ? "Kategori diarsipkan." : "Kategori diaktifkan kembali." };
    },
    [mutate, runRemote],
  );

  const deleteCategory = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => deleteCategoryAction(id));
      const draft = storeRef.current;
      const category = draft.categories.find((cat) => cat.id === id);
      if (!category) return { ok: false, error: "Kategori tidak ditemukan." };
      const used = draft.transactions.filter((tx) => tx.category_id === id).length;
      if (used > 0) {
        return { ok: false, error: `Kategori ${category.name} dipakai ${used} transaksi. Arsipkan saja.` };
      }
      mutate((next) => {
        next.categories = next.categories.filter((cat) => cat.id !== id);
      });
      return { ok: true, message: "Kategori dihapus." };
    },
    [mutate, runRemote],
  );

  const saveAsset = useCallback(
    async (input: AssetFormInput, id?: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) {
        const gold = storeRef.current.gold_price;
        return runRemote(() =>
          saveAssetAction(
            input,
            id,
            gold ? { price_per_gram: gold.price_per_gram, fetched_at: gold.fetched_at } : null,
          ),
        );
      }
      if (!id) {
        const assetCount = storeRef.current.assets.length;
        if (!hasCapacity(assetCount, entitlements.maxAssets)) {
          return { ok: false, error: limitMessage(entitlements, "aset non-kas", entitlements.maxAssets) };
        }
      }
      const name = input.name.trim();
      if (name.length < 1) return { ok: false, error: "Nama aset wajib diisi." };
      if (!(ASSET_CATEGORIES as readonly string[]).includes(input.category)) {
        return { ok: false, error: "Kategori aset tidak valid." };
      }
      if (isFutureDate(input.purchase_date)) return { ok: false, error: "Tanggal perolehan tidak boleh di masa depan." };
      if (!Number.isFinite(input.purchase_price) || input.purchase_price < 0) {
        return { ok: false, error: "Harga perolehan tidak boleh negatif." };
      }
      if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
        return { ok: false, error: "Jumlah aset harus lebih dari 0." };
      }
      const autoValuation = input.auto_valuation === true && input.category === "gold";
      const unit = autoValuation ? "gram" : input.unit.trim();
      if (!unit) return { ok: false, error: "Satuan wajib diisi." };
      if (!autoValuation && input.current_value !== null && (!Number.isFinite(input.current_value) || input.current_value < 0)) {
        return { ok: false, error: "Nilai saat ini tidak boleh negatif." };
      }
      const draft = storeRef.current;
      const old = id ? draft.assets.find((asset) => asset.id === id) : undefined;
      if (id && !old) return { ok: false, error: "Aset tidak ditemukan." };
      const assetId = old?.id ?? uid("asset");
      const now = new Date().toISOString();
      const gold = draft.gold_price;
      const autoValue = autoValuation && gold ? roundMoney(D(gold.price_per_gram).mul(D(input.quantity))) : null;
      const manualValue =
        input.current_value !== null && Number.isFinite(input.current_value)
          ? roundMoney(D(input.current_value))
          : null;

      mutate((next) => {
        const today = todayISO();
        const recordAutoValuation = (targetId: string, value: number, note: string) => {
          const existing = next.asset_valuations.find(
            (val) => val.asset_id === targetId && val.valued_at === today,
          );
          if (existing) {
            existing.value = value;
            existing.note = note;
          } else {
            next.asset_valuations.push({ id: uid("val"), asset_id: targetId, value, valued_at: today, note });
          }
        };

        if (old) {
          const asset = next.assets.find((item) => item.id === assetId);
          if (!asset) return;
          asset.name = name;
          asset.category = input.category;
          asset.purchase_date = datePart(input.purchase_date);
          asset.purchase_price = roundMoney(D(input.purchase_price));
          asset.quantity = input.quantity;
          asset.unit = unit;
          asset.auto_valuation = autoValuation;
          asset.notes = input.notes.trim();
          if (autoValuation) {
            if (autoValue !== null && gold) {
              asset.current_value = autoValue;
              asset.valuation_source = "api";
              asset.valuation_updated_at = gold.fetched_at;
              recordAutoValuation(assetId, autoValue, "Harga emas otomatis");
            }
          } else {
            if (old.auto_valuation) asset.valuation_source = "manual";
            if (manualValue !== null && manualValue !== old.current_value) {
              asset.current_value = manualValue;
              asset.valuation_updated_at = now;
              asset.valuation_source = "manual";
              next.asset_valuations.push({
                id: uid("val"),
                asset_id: assetId,
                value: manualValue,
                valued_at: today,
                note: "Pembaruan dari edit aset",
              });
            }
          }
        } else {
          const initialValue = autoValuation ? autoValue : manualValue;
          const asset: Asset = {
            id: assetId,
            name,
            category: input.category as AssetCategory,
            purchase_date: datePart(input.purchase_date),
            purchase_price: roundMoney(D(input.purchase_price)),
            quantity: input.quantity,
            unit,
            current_value: initialValue,
            valuation_source: autoValuation && autoValue !== null ? "api" : "manual",
            auto_valuation: autoValuation,
            valuation_updated_at:
              autoValuation && autoValue !== null && gold
                ? gold.fetched_at
                : initialValue !== null
                  ? now
                  : null,
            notes: input.notes.trim(),
            created_at: now,
          };
          next.assets.push(asset);
          if (initialValue !== null) {
            next.asset_valuations.push({
              id: uid("val"),
              asset_id: assetId,
              value: initialValue,
              valued_at: today,
              note: autoValuation ? "Harga emas otomatis" : "Nilai awal",
            });
          }
        }
        syncTodaySnapshots(next);
      });
      return { ok: true, id: assetId, message: old ? "Aset diperbarui." : "Aset ditambahkan." };
    },
    [entitlements, mutate, runRemote],
  );

  const addValuation = useCallback(
    async (assetId: string, value: number, valuedAt: string, note: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) {
        return runRemote(() => addValuationAction(assetId, value, valuedAt, note));
      }
      if (!Number.isFinite(value) || value < 0) return { ok: false, error: "Nilai valuasi tidak boleh negatif." };
      if (isFutureDate(valuedAt)) return { ok: false, error: "Tanggal valuasi tidak boleh di masa depan." };
      const targetAsset = storeRef.current.assets.find((asset) => asset.id === assetId);
      if (!targetAsset) {
        return { ok: false, error: "Aset tidak ditemukan." };
      }
      if (targetAsset.category === "gold" && targetAsset.auto_valuation) {
        return {
          ok: false,
          error: "Emas dengan valuasi otomatis mengikuti harga pasar. Matikan valuasi otomatis dulu untuk mengisi manual.",
        };
      }
      const rounded = roundMoney(D(value));
      mutate((next) => {
        const asset = next.assets.find((item) => item.id === assetId);
        if (!asset) return;
        asset.current_value = rounded;
        asset.valuation_source = "manual";
        asset.auto_valuation = false;
        asset.valuation_updated_at = dateToOccurredAt(valuedAt);
        next.asset_valuations.push({
          id: uid("val"),
          asset_id: assetId,
          value: rounded,
          valued_at: datePart(valuedAt),
          note: note.trim() || "Valuasi manual",
        });
        syncTodaySnapshots(next);
      });
      return { ok: true, message: "Valuasi aset ditambahkan." };
    },
    [mutate, runRemote],
  );

  const deleteAsset = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => deleteAssetAction(id));
      if (!storeRef.current.assets.some((asset) => asset.id === id)) {
        return { ok: false, error: "Aset tidak ditemukan." };
      }
      mutate((next) => {
        next.assets = next.assets.filter((asset) => asset.id !== id);
        next.asset_valuations = next.asset_valuations.filter((val) => val.asset_id !== id);
        syncTodaySnapshots(next);
      });
      return { ok: true, message: "Aset dihapus." };
    },
    [mutate, runRemote],
  );

  const saveGoal = useCallback(
    async (input: GoalFormInput, id?: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => saveGoalAction(input, id));
      if (!id) {
        const goalCount = storeRef.current.saving_goals.filter((goal) => goal.status !== "archived").length;
        if (!hasCapacity(goalCount, entitlements.maxGoals)) {
          return { ok: false, error: limitMessage(entitlements, "target tabungan", entitlements.maxGoals) };
        }
      }
      const name = input.name.trim();
      if (name.length < 1) return { ok: false, error: "Nama target wajib diisi." };
      if (!isPositiveAmount(input.target_amount)) return { ok: false, error: "Target nominal harus lebih dari 0." };
      if (input.start_date && isFutureDate(input.start_date)) return { ok: false, error: "Tanggal mulai tidak boleh di masa depan." };
      if (!isValidHexColor(input.color)) return { ok: false, error: "Warna target tidak valid." };
      const old = id ? storeRef.current.saving_goals.find((goal) => goal.id === id) : undefined;
      if (id && !old) return { ok: false, error: "Target tidak ditemukan." };
      const deadline = datePart(input.deadline);
      if (!old || deadline !== old.deadline) {
        if (deadline < todayISO()) return { ok: false, error: "Tenggat tidak boleh sebelum hari ini." };
      }
      const goalId = old?.id ?? uid("goal");
      mutate((next) => {
        if (old) {
          const goal = next.saving_goals.find((item) => item.id === goalId);
          if (!goal) return;
          goal.name = name;
          goal.target_amount = roundMoney(D(input.target_amount));
          goal.deadline = deadline;
          goal.start_date = datePart(input.start_date || goal.start_date);
          goal.icon = input.icon;
          goal.color = input.color;
          goal.notes = input.notes.trim();
          syncGoalStatus(next, goalId);
        } else {
          const goal: SavingGoal = {
            id: goalId,
            name,
            target_amount: roundMoney(D(input.target_amount)),
            deadline,
            start_date: datePart(input.start_date || todayISO()),
            status: "active",
            icon: input.icon,
            color: input.color,
            notes: input.notes.trim(),
            created_at: new Date().toISOString(),
          };
          next.saving_goals.push(goal);
        }
      });
      return { ok: true, id: goalId, message: old ? "Target diperbarui." : "Target ditambahkan." };
    },
    [entitlements, mutate, runRemote],
  );

  const archiveGoal = useCallback(
    async (id: string, archived: boolean): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => archiveGoalAction(id, archived));
      const draft = storeRef.current;
      const goal = draft.saving_goals.find((item) => item.id === id);
      if (!goal) return { ok: false, error: "Target tidak ditemukan." };
      if (!archived && goal.status === "archived") {
        const goalCount = draft.saving_goals.filter((item) => item.status !== "archived").length;
        if (!hasCapacity(goalCount, entitlements.maxGoals)) {
          return { ok: false, error: limitMessage(entitlements, "target tabungan", entitlements.maxGoals) };
        }
      }
      mutate((next) => {
        const target = next.saving_goals.find((item) => item.id === id);
        if (!target) return;
        if (archived) {
          target.status = "archived";
        } else {
          target.status = "active";
          syncGoalStatus(next, id);
        }
      });
      return { ok: true, message: archived ? "Target diarsipkan." : "Target diaktifkan kembali." };
    },
    [entitlements, mutate, runRemote],
  );

  const deleteGoal = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => deleteGoalAction(id));
      if (!storeRef.current.saving_goals.some((goal) => goal.id === id)) {
        return { ok: false, error: "Target tidak ditemukan." };
      }
      mutate((next) => {
        next.saving_goals = next.saving_goals.filter((goal) => goal.id !== id);
        next.goal_contributions = next.goal_contributions.filter((item) => item.goal_id !== id);
      });
      return { ok: true, message: "Target dan riwayat kontribusinya dihapus." };
    },
    [mutate, runRemote],
  );

  const saveBudget = useCallback(
    async (input: BudgetFormInput, id?: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => saveBudgetAction(input, id));
      if (!id && !hasCapacity(storeRef.current.budgets.length, entitlements.maxBudgets)) {
        return { ok: false, error: limitMessage(entitlements, "anggaran aktif", entitlements.maxBudgets) };
      }
      if (!isPositiveAmount(input.amount)) return { ok: false, error: "Batas anggaran harus lebih dari 0." };
      const warnPct = Math.round(input.warn_pct);
      if (!Number.isFinite(warnPct) || warnPct < 1 || warnPct > 100) {
        return { ok: false, error: "Ambang peringatan harus antara 1 dan 100%." };
      }
      const period = input.period ?? "monthly";
      if (period !== "daily" && period !== "weekly" && period !== "monthly") {
        return { ok: false, error: "Periode anggaran tidak valid." };
      }
      const categoryId = input.category_id || null;
      if (categoryId) {
        const category = storeRef.current.categories.find((item) => item.id === categoryId);
        if (!category) return { ok: false, error: "Kategori tidak ditemukan." };
        if (category.type !== "expense") return { ok: false, error: "Anggaran hanya untuk kategori pengeluaran." };
        if (category.is_archived) return { ok: false, error: "Kategori sudah diarsipkan." };
      }
      const duplicate = storeRef.current.budgets.some(
        (item) =>
          item.id !== id &&
          (item.category_id ?? null) === categoryId &&
          (item.period ?? "monthly") === period,
      );
      if (duplicate) return { ok: false, error: "Anggaran untuk kategori dan periode ini sudah ada." };
      const old = id ? storeRef.current.budgets.find((item) => item.id === id) : undefined;
      if (id && !old) return { ok: false, error: "Anggaran tidak ditemukan." };
      const budgetId = old?.id ?? uid("budget");
      mutate((next) => {
        if (old) {
          const budget = next.budgets.find((item) => item.id === budgetId);
          if (!budget) return;
          budget.category_id = categoryId;
          budget.amount = roundMoney(D(input.amount));
          budget.warn_pct = warnPct;
          budget.period = period;
        } else {
          const budget: Budget = {
            id: budgetId,
            category_id: categoryId,
            amount: roundMoney(D(input.amount)),
            warn_pct: warnPct,
            period,
            created_at: new Date().toISOString(),
          };
          next.budgets.push(budget);
        }
      });
      return { ok: true, id: budgetId, message: old ? "Anggaran diperbarui." : "Anggaran ditambahkan." };
    },
    [entitlements, mutate, runRemote],
  );

  const deleteBudget = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => deleteBudgetAction(id));
      if (!storeRef.current.budgets.some((item) => item.id === id)) {
        return { ok: false, error: "Anggaran tidak ditemukan." };
      }
      mutate((next) => {
        next.budgets = next.budgets.filter((item) => item.id !== id);
      });
      return { ok: true, message: "Anggaran dihapus." };
    },
    [mutate, runRemote],
  );

  const saveReminder = useCallback(
    async (input: ReminderFormInput, id?: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => saveReminderAction(input, id));
      if (!id && !hasCapacity(storeRef.current.reminders.length, entitlements.maxReminders)) {
        return { ok: false, error: limitMessage(entitlements, "pengingat", entitlements.maxReminders) };
      }
      const title = input.title.trim();
      if (title.length < 1) return { ok: false, error: "Nama pengingat wajib diisi." };
      if (title.length > 120) return { ok: false, error: "Nama pengingat maksimal 120 karakter." };
      const dueDate = datePart(input.due_date);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return { ok: false, error: "Tanggal jatuh tempo wajib diisi." };
      if (!["none", "monthly", "weekly", "daily"].includes(input.repeat)) {
        return { ok: false, error: "Pola pengulangan tidak valid." };
      }
      const remindTime = input.remind_time?.trim() ? input.remind_time.trim() : null;
      if (remindTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(remindTime)) {
        return { ok: false, error: "Jam pengingat tidak valid." };
      }
      const before = Math.trunc(input.remind_before_days);
      if (!Number.isFinite(before) || before < 0 || before > 30) {
        return { ok: false, error: "Pengingat H- harus antara 0 dan 30 hari." };
      }
      let amount: number | null = null;
      if (input.amount !== null && input.amount !== undefined) {
        if (!isPositiveAmount(input.amount)) return { ok: false, error: "Nominal harus lebih dari 0." };
        amount = roundMoney(D(input.amount));
      }
      const old = id ? storeRef.current.reminders.find((item) => item.id === id) : undefined;
      if (id && !old) return { ok: false, error: "Pengingat tidak ditemukan." };
      const reminderId = old?.id ?? uid("reminder");
      mutate((next) => {
        if (old) {
          const reminder = next.reminders.find((item) => item.id === reminderId);
          if (!reminder) return;
          reminder.title = title;
          reminder.amount = amount;
          reminder.due_date = dueDate;
          reminder.repeat = input.repeat;
          reminder.remind_time = remindTime;
          reminder.remind_before_days = before;
        } else {
          const reminder: Reminder = {
            id: reminderId,
            title,
            amount,
            due_date: dueDate,
            repeat: input.repeat,
            remind_time: remindTime,
            remind_before_days: before,
            is_active: true,
            created_at: new Date().toISOString(),
          };
          next.reminders.push(reminder);
        }
      });
      return { ok: true, id: reminderId, message: old ? "Pengingat diperbarui." : "Pengingat ditambahkan." };
    },
    [entitlements, mutate, runRemote],
  );

  const setReminderActive = useCallback(
    async (id: string, active: boolean): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => setReminderActiveAction(id, active));
      const current = storeRef.current.reminders.find((item) => item.id === id);
      if (!current) {
        return { ok: false, error: "Pengingat tidak ditemukan." };
      }
      if (active && !current.is_active) {
        const activeCount = storeRef.current.reminders.filter((item) => item.is_active).length;
        if (!hasCapacity(activeCount, entitlements.maxReminders)) {
          return { ok: false, error: limitMessage(entitlements, "pengingat aktif", entitlements.maxReminders) };
        }
      }
      mutate((next) => {
        const reminder = next.reminders.find((item) => item.id === id);
        if (reminder) reminder.is_active = active;
      });
      return { ok: true, message: active ? "Pengingat diaktifkan." : "Pengingat dinonaktifkan." };
    },
    [entitlements, mutate, runRemote],
  );

  const deleteReminder = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => deleteReminderAction(id));
      if (!storeRef.current.reminders.some((item) => item.id === id)) {
        return { ok: false, error: "Pengingat tidak ditemukan." };
      }
      mutate((next) => {
        next.reminders = next.reminders.filter((item) => item.id !== id);
      });
      return { ok: true, message: "Pengingat dihapus." };
    },
    [mutate, runRemote],
  );

  const createTelegramLinkCode = useCallback(async (): Promise<TelegramLinkCodeInfo> => {
    if (!SUPABASE_AUTH_ENABLED) {
      return {
        ok: false,
        error: "Telegram memerlukan akun cloud Supabase. Mode lokal belum mendukung penautan Telegram.",
      };
    }
    try {
      const result = await createTelegramLinkCodeAction();
      return {
        ok: result.ok,
        error: result.error,
        code: result.code,
        deep_link: result.deep_link,
        expires_at: result.expires_at,
      };
    } catch {
      return { ok: false, error: "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi." };
    }
  }, []);

  const getTelegramLinkCode = useCallback(async (): Promise<TelegramLinkCodeInfo> => {
    if (!SUPABASE_AUTH_ENABLED) return { ok: true };
    try {
      const result = await getTelegramLinkCodeAction();
      return {
        ok: result.ok,
        error: result.error,
        code: result.code,
        deep_link: result.deep_link,
        expires_at: result.expires_at,
      };
    } catch {
      return { ok: false, error: "Tidak dapat terhubung ke server." };
    }
  }, []);

  const unlinkTelegram = useCallback(async (): Promise<ActionResult> => {
    if (!SUPABASE_AUTH_ENABLED) {
      return { ok: false, error: "Telegram memerlukan akun cloud Supabase." };
    }
    return runRemote(() => unlinkTelegramAction());
  }, [runRemote]);

  const addContribution = useCallback(
    async (goalId: string, input: ContributionFormInput, id?: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) {
        return runRemote(() => addContributionAction(goalId, input, id));
      }
      if (!storeRef.current.saving_goals.some((goal) => goal.id === goalId)) {
        return { ok: false, error: "Target tidak ditemukan." };
      }
      if (!isPositiveAmount(input.amount)) return { ok: false, error: "Nominal kontribusi harus lebih dari 0." };
      if (isFutureDate(input.date)) return { ok: false, error: "Tanggal kontribusi tidak boleh di masa depan." };
      const existing = id
        ? storeRef.current.goal_contributions.find((item) => item.id === id && item.goal_id === goalId)
        : undefined;
      if (id && !existing) return { ok: false, error: "Kontribusi tidak ditemukan." };
      mutate((next) => {
        if (existing) {
          const row = next.goal_contributions.find((item) => item.id === existing.id);
          if (!row) return;
          row.amount = roundMoney(D(input.amount));
          row.contributed_at = datePart(input.date);
          row.note = input.note.trim();
        } else {
          next.goal_contributions.push({
            id: uid("gc"),
            goal_id: goalId,
            amount: roundMoney(D(input.amount)),
            contributed_at: datePart(input.date),
            note: input.note.trim(),
          });
        }
        syncGoalStatus(next, goalId);
      });
      return {
        ok: true,
        message: existing ? "Kontribusi diperbarui." : "Kontribusi dicatat sebagai earmark.",
      };
    },
    [mutate, runRemote],
  );

  const deleteContribution = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => deleteContributionAction(id));
      const target = storeRef.current.goal_contributions.find((item) => item.id === id);
      if (!target) {
        return { ok: false, error: "Kontribusi tidak ditemukan." };
      }
      mutate((next) => {
        next.goal_contributions = next.goal_contributions.filter((item) => item.id !== id);
        syncGoalStatus(next, target.goal_id);
      });
      return { ok: true, message: "Kontribusi dihapus." };
    },
    [mutate, runRemote],
  );

  const savePortfolioTransaction = useCallback(
    async (input: PortfolioTransactionFormInput, id?: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) {
        return runRemote(() => savePortfolioTransactionAction(input, id));
      }
      if (!entitlements.portfolioTransactions) {
        return { ok: false, error: featureMessage(entitlements, "transaksi portofolio saham") };
      }
      const draft = storeRef.current;
      const symbol = input.symbol.trim().toUpperCase();
      if (!id && input.type === "buy") {
        let held = new Set<string>();
        try {
          held = new Set(
            calculatePortfolio(draft)
              .holdings.filter((holding) => holding.lots > 0)
              .map((holding) => holding.symbol),
          );
        } catch {
          held = new Set(draft.portfolio_transactions.map((tx) => tx.symbol));
        }
        if (!held.has(symbol) && !hasCapacity(held.size, entitlements.maxStocks)) {
          return { ok: false, error: limitMessage(entitlements, "saham di portofolio", entitlements.maxStocks) };
        }
      }
      if (!draft.stocks.some((stock) => stock.symbol === symbol)) {
        return { ok: false, error: "Kode saham tidak ditemukan." };
      }
      if (!Number.isInteger(input.lots) || input.lots <= 0) {
        return { ok: false, error: "Lots harus bilangan bulat lebih dari 0." };
      }
      if (!Number.isFinite(input.price_per_share) || input.price_per_share <= 0) {
        return { ok: false, error: "Harga per lembar harus lebih dari 0." };
      }
      if (!Number.isFinite(input.fee) || input.fee < 0) {
        return { ok: false, error: "Biaya transaksi tidak boleh negatif." };
      }
      if (isFutureDate(input.transaction_date)) return { ok: false, error: "Tanggal transaksi tidak boleh di masa depan." };
      const old = id ? draft.portfolio_transactions.find((tx) => tx.id === id) : undefined;
      if (id && !old) return { ok: false, error: "Transaksi portofolio tidak ditemukan." };

      const walletId = input.wallet_id ?? null;
      if (walletId) {
        const wallet = draft.wallets.find((item) => item.id === walletId);
        if (!wallet) return { ok: false, error: "Dompet tidak ditemukan." };
        if (wallet.is_archived) return { ok: false, error: `Dompet ${wallet.name} sudah diarsipkan.` };
        if (input.type === "buy") {
          let available = D(wallet.current_balance);
          if (old && old.wallet_id === walletId) {
            const oldGross = D(old.lots).mul(100).mul(D(old.price_per_share));
            available =
              old.type === "buy"
                ? available.plus(oldGross.plus(D(old.fee)))
                : available.minus(oldGross.minus(D(old.fee)));
          }
          const total = D(input.lots).mul(100).mul(D(input.price_per_share)).plus(D(input.fee));
          if (available.lt(total)) {
            return {
              ok: false,
              error: `Saldo ${wallet.name} tidak cukup. Tersedia ${formatRupiah(available.toNumber())}.`,
            };
          }
        }
      }

      const nextTx: PortfolioTransaction = {
        id: old?.id ?? uid("ptx"),
        symbol,
        type: input.type,
        lots: input.lots,
        price_per_share: roundMoney(D(input.price_per_share)),
        fee: roundMoney(D(input.fee)),
        transaction_date: datePart(input.transaction_date),
        note: input.note.trim(),
        wallet_id: walletId,
        created_at: old?.created_at ?? new Date().toISOString(),
      };
      const nextList = old
        ? draft.portfolio_transactions.map((tx) => (tx.id === nextTx.id ? nextTx : tx))
        : [...draft.portfolio_transactions, nextTx];

      let check: { ok: true } | { ok: false; error: string };
      try {
        calculatePortfolio({ ...draft, portfolio_transactions: nextList });
        check = { ok: true };
      } catch (error) {
        const rawMessage = error instanceof Error ? error.message : "Transaksi portofolio tidak valid.";
        if (rawMessage.includes("melebihi lots")) {
          let available = 0;
          try {
            const holding = calculatePortfolio(draft).holdings.find((item) => item.symbol === symbol);
            available = holding?.lots ?? 0;
          } catch {
            available = 0;
          }
          check = { ok: false, error: `${rawMessage}. Lots tersedia: ${available}` };
        } else {
          check = { ok: false, error: rawMessage };
        }
      }
      if (!check.ok) return check;

      mutate((next) => {
        next.portfolio_transactions = nextList;
        recalcWalletBalances(next);
        syncTodaySnapshots(next);
      });
      return { ok: true, id: nextTx.id, message: old ? "Transaksi portofolio diperbarui." : "Transaksi portofolio disimpan." };
    },
    [entitlements, mutate, runRemote],
  );

  const deletePortfolioTransaction = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) {
        return runRemote(() => deletePortfolioTransactionAction(id));
      }
      const draft = storeRef.current;
      if (!draft.portfolio_transactions.some((tx) => tx.id === id)) {
        return { ok: false, error: "Transaksi portofolio tidak ditemukan." };
      }
      const nextList = draft.portfolio_transactions.filter((tx) => tx.id !== id);
      const check = validatePortfolio(draft, nextList);
      if (!check.ok) {
        return { ok: false, error: `Tidak bisa dihapus karena ada penjualan setelahnya. ${check.error}` };
      }
      mutate((next) => {
        next.portfolio_transactions = nextList;
        recalcWalletBalances(next);
        syncTodaySnapshots(next);
      });
      return { ok: true, message: "Transaksi portofolio dihapus." };
    },
    [mutate, runRemote],
  );

  const saveDividend = useCallback(
    async (input: DividendFormInput, id?: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => saveDividendAction(input, id));
      if (!entitlements.dividends) {
        return { ok: false, error: featureMessage(entitlements, "dividen dan P/L realisasi") };
      }
      const draft = storeRef.current;
      const symbol = input.symbol.trim().toUpperCase();
      if (!draft.stocks.some((stock) => stock.symbol === symbol)) {
        return { ok: false, error: "Kode saham tidak ditemukan." };
      }
      if (!isPositiveAmount(input.amount)) return { ok: false, error: "Nominal dividen harus lebih dari 0." };
      if (isFutureDate(input.payment_date)) return { ok: false, error: "Tanggal pembayaran tidak boleh di masa depan." };
      const old = id ? draft.dividends.find((item) => item.id === id) : undefined;
      if (id && !old) return { ok: false, error: "Dividen tidak ditemukan." };
      const dividendId = old?.id ?? uid("div");
      mutate((next) => {
        const row = {
          id: dividendId,
          symbol,
          amount: roundMoney(D(input.amount)),
          payment_date: datePart(input.payment_date),
          note: input.note.trim(),
        };
        if (old) {
          const index = next.dividends.findIndex((item) => item.id === dividendId);
          next.dividends[index] = row;
        } else {
          next.dividends.push(row);
        }
        syncTodaySnapshots(next);
      });
      return { ok: true, id: dividendId, message: old ? "Dividen diperbarui." : "Dividen dicatat." };
    },
    [entitlements, mutate, runRemote],
  );

  const deleteDividend = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => deleteDividendAction(id));
      if (!storeRef.current.dividends.some((item) => item.id === id)) {
        return { ok: false, error: "Dividen tidak ditemukan." };
      }
      mutate((next) => {
        next.dividends = next.dividends.filter((item) => item.id !== id);
        syncTodaySnapshots(next);
      });
      return { ok: true, message: "Dividen dihapus." };
    },
    [mutate, runRemote],
  );

  const addWatchlist = useCallback(
    async (symbol: string, note: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => addWatchlistAction(symbol, note));
      const draft = storeRef.current;
      if (!hasCapacity(draft.watchlist.length, entitlements.maxWatchlist)) {
        return { ok: false, error: limitMessage(entitlements, "watchlist saham", entitlements.maxWatchlist) };
      }
      const cleanSymbol = symbol.trim().toUpperCase();
      if (!draft.stocks.some((stock) => stock.symbol === cleanSymbol)) {
        return { ok: false, error: "Kode saham tidak ditemukan." };
      }
      if (draft.watchlist.some((item) => item.symbol === cleanSymbol)) {
        return { ok: false, error: `${cleanSymbol} sudah ada di watchlist.` };
      }
      mutate((next) => {
        next.watchlist.push({
          id: uid("watch"),
          symbol: cleanSymbol,
          note: note.trim(),
          created_at: new Date().toISOString(),
        });
      });
      return { ok: true, message: `${cleanSymbol} ditambahkan ke watchlist.` };
    },
    [entitlements, mutate, runRemote],
  );

  const removeWatchlist = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) return runRemote(() => removeWatchlistAction(id));
      if (!storeRef.current.watchlist.some((item) => item.id === id)) {
        return { ok: false, error: "Item watchlist tidak ditemukan." };
      }
      mutate((next) => {
        next.watchlist = next.watchlist.filter((item) => item.id !== id);
      });
      return { ok: true, message: "Saham dihapus dari watchlist." };
    },
    [mutate, runRemote],
  );

  const applyQuotes = useCallback(
    (quotes: QuoteUpdate[]) => {
      if (quotes.length === 0) return;
      const current = storeRef.current;
      const hasChange = quotes.some((quote) => {
        const stock = current.stocks.find((item) => item.symbol === quote.symbol);
        if (!stock) return false;
        return (
          stock.last_price !== quote.price ||
          stock.previous_close !== quote.previous_close ||
          stock.last_price_at !== quote.fetched_at ||
          stock.price_source !== quote.source
        );
      });
      if (!hasChange) return;
      mutate((next) => {
        const today = todayISO();
        for (const quote of quotes) {
          const stock = next.stocks.find((item) => item.symbol === quote.symbol);
          if (!stock) continue;
          stock.last_price = quote.price;
          stock.previous_close = quote.previous_close;
          stock.last_price_at = quote.fetched_at;
          stock.price_source = quote.source;
          const existing = next.stock_price_history.find(
            (bar) => bar.symbol === quote.symbol && bar.trade_date === today,
          );
          if (existing) {
            existing.close = quote.price;
            existing.source = quote.source;
          } else {
            next.stock_price_history.push({
              symbol: quote.symbol,
              trade_date: today,
              close: quote.price,
              source: quote.source,
            });
          }
        }
        syncTodaySnapshots(next);
      });
    },
    [mutate],
  );

  const applyGoldQuote = useCallback(
    (quote: GoldQuote) => {
      const current = storeRef.current;
      const previous = current.gold_price;
      if (
        previous &&
        previous.fetched_at === quote.fetched_at &&
        previous.price_per_gram === quote.price_per_gram &&
        previous.source === quote.source
      ) {
        return;
      }
      if (SUPABASE_AUTH_ENABLED) {
        mutate((next) => {
          next.gold_price = quote;
        });
        const hasAutoGold = current.assets.some(
          (asset) => asset.category === "gold" && asset.auto_valuation === true,
        );
        const email = session?.email ?? null;
        const lastSync = lastGoldSyncRef.current;
        if (
          hasAutoGold &&
          !goldSyncInflightRef.current &&
          (!lastSync || lastSync.price !== quote.price_per_gram || lastSync.email !== email)
        ) {
          goldSyncInflightRef.current = true;
          lastGoldSyncRef.current = { price: quote.price_per_gram, email };
          void syncGoldAssetValuationsAction(quote.price_per_gram, quote.fetched_at)
            .then((result) => {
              if (result.ok && result.store) applyRemoteStore(result.store);
            })
            .catch(() => undefined)
            .finally(() => {
              goldSyncInflightRef.current = false;
            });
        }
        return;
      }
      mutate((next) => {
        next.gold_price = quote;
        const today = todayISO();
        let assetsChanged = false;
        for (const asset of next.assets) {
          if (asset.category !== "gold" || asset.auto_valuation !== true) continue;
          const value = roundMoney(D(quote.price_per_gram).mul(D(asset.quantity)));
          if (asset.current_value === value && asset.valuation_source === "api") continue;
          asset.current_value = value;
          asset.valuation_source = "api";
          asset.valuation_updated_at = quote.fetched_at;
          const existing = next.asset_valuations.find(
            (val) => val.asset_id === asset.id && val.valued_at === today,
          );
          if (existing) {
            existing.value = value;
            existing.note = "Harga emas otomatis";
          } else {
            next.asset_valuations.push({
              id: uid("val"),
              asset_id: asset.id,
              value,
              valued_at: today,
              note: "Harga emas otomatis",
            });
          }
          assetsChanged = true;
        }
        if (assetsChanged) syncTodaySnapshots(next);
      });
    },
    [mutate, applyRemoteStore, session],
  );

  const applyPriceHistory = useCallback(
    (bars: StockPriceBar[]) => {
      if (bars.length === 0) return;
      const current = storeRef.current;
      const hasChange = bars.some((bar) => {
        const existing = current.stock_price_history.find(
          (item) => item.symbol === bar.symbol && item.trade_date === bar.trade_date,
        );
        return !existing || existing.close !== bar.close || existing.source !== bar.source;
      });
      if (!hasChange) return;
      mutate((next) => {
        for (const bar of bars) {
          const existing = next.stock_price_history.find(
            (item) => item.symbol === bar.symbol && item.trade_date === bar.trade_date,
          );
          if (existing) {
            existing.close = bar.close;
            if (bar.source) existing.source = bar.source;
          } else {
            next.stock_price_history.push({ ...bar });
          }
        }
      });
    },
    [mutate],
  );

  const createConversation = useCallback(
    async (title: string): Promise<string | null> => {
      if (SUPABASE_AUTH_ENABLED) {
        const result = await createConversationAction(title);
        if (!result.ok || !result.id) {
          toast.error(result.error ?? "Percakapan gagal dibuat.");
          return null;
        }
        const id = result.id;
        const now = new Date().toISOString();
        mutate((next) => {
          const conversation: AiConversation = {
            id,
            title: title.slice(0, 60) || "Percakapan baru",
            created_at: now,
            updated_at: now,
            messages: [],
          };
          next.ai_conversations.unshift(conversation);
        });
        return id;
      }
      if (entitlements.aiMessagesPerMonth <= 0) {
        toast.error(featureMessage(entitlements, "AI Assistant"));
        return null;
      }
      const id = uid("conv");
      mutate((next) => {
        const conversation: AiConversation = {
          id,
          title: title.slice(0, 60) || "Percakapan baru",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          messages: [],
        };
        next.ai_conversations.unshift(conversation);
      });
      return id;
    },
    [entitlements, mutate],
  );

  const appendMessage = useCallback(
    async (
      conversationId: string,
      message: Omit<AiMessage, "id" | "created_at">,
    ): Promise<string | null> => {
      if (SUPABASE_AUTH_ENABLED) {
        const result = await appendMessageAction(conversationId, message);
        if (!result.ok || !result.id) {
          toast.error(result.error ?? "Pesan gagal disimpan.");
          return null;
        }
        const id = result.id;
        const createdAt = result.created_at ?? new Date().toISOString();
        mutate((next) => {
          const conversation = next.ai_conversations.find((conv) => conv.id === conversationId);
          if (!conversation) return;
          conversation.messages.push({ ...message, id, created_at: createdAt });
          conversation.updated_at = createdAt;
        });
        return id;
      }
      if (!storeRef.current.ai_conversations.some((conv) => conv.id === conversationId)) return null;
      const id = uid("msg");
      mutate((next) => {
        const conversation = next.ai_conversations.find((conv) => conv.id === conversationId);
        if (!conversation) return;
        const now = new Date().toISOString();
        conversation.messages.push({ ...message, id, created_at: now });
        conversation.updated_at = now;
      });
      return id;
    },
    [mutate],
  );

  const deleteConversation = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (SUPABASE_AUTH_ENABLED) {
        const result = await deleteConversationAction(id);
        if (!result.ok) {
          toast.error(result.error ?? "Percakapan gagal dihapus.");
          return result;
        }
        mutate((next) => {
          next.ai_conversations = next.ai_conversations.filter((conv) => conv.id !== id);
        });
        return { ok: true };
      }
      mutate((next) => {
        next.ai_conversations = next.ai_conversations.filter((conv) => conv.id !== id);
      });
      return { ok: true };
    },
    [mutate],
  );

  const createWorkspace = useCallback(
    async (input: WorkspaceFormInput): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => createWorkspaceAction(input));
    },
    [runRemote],
  );

  const updateWorkspace = useCallback(
    async (id: string, input: WorkspaceFormInput): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => updateWorkspaceAction(id, input));
    },
    [runRemote],
  );

  const archiveWorkspace = useCallback(
    async (id: string, archived: boolean): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => archiveWorkspaceAction(id, archived));
    },
    [runRemote],
  );

  const createWorkspaceInvite = useCallback(
    async (
      workspaceId: string,
      input: WorkspaceInviteFormInput,
    ): Promise<WorkspaceInviteCreated> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      try {
        const result = await createWorkspaceInviteAction(workspaceId, input);
        if (result.store) applyRemoteStore(result.store);
        if (!result.ok || !result.invite) {
          return { ok: false, error: result.error ?? "Undangan gagal dibuat." };
        }
        return result.invite;
      } catch {
        return { ok: false, error: WORKSPACE_CONNECTION_ERROR };
      }
    },
    [applyRemoteStore],
  );

  const revokeWorkspaceInvite = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => revokeWorkspaceInviteAction(id));
    },
    [runRemote],
  );

  const previewWorkspaceInvite = useCallback(
    async (token: string): Promise<WorkspaceInvitePreview> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      try {
        return await previewWorkspaceInviteAction(token);
      } catch {
        return { ok: false, error: WORKSPACE_CONNECTION_ERROR };
      }
    },
    [],
  );

  const acceptWorkspaceInvite = useCallback(
    async (token: string): Promise<WorkspaceAcceptResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      try {
        const result = await acceptWorkspaceInviteAction(token);
        if (result.store) applyRemoteStore(result.store);
        return {
          ok: result.ok,
          error: result.error,
          workspace_id: result.workspace_id,
          already_member: result.already_member,
        };
      } catch {
        return { ok: false, error: WORKSPACE_CONNECTION_ERROR };
      }
    },
    [applyRemoteStore],
  );

  const updateWorkspaceMemberRole = useCallback(
    async (
      workspaceId: string,
      userId: string,
      role: "admin" | "member" | "viewer",
    ): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => updateWorkspaceMemberRoleAction(workspaceId, userId, role));
    },
    [runRemote],
  );

  const removeWorkspaceMember = useCallback(
    async (workspaceId: string, userId: string): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => removeWorkspaceMemberAction(workspaceId, userId));
    },
    [runRemote],
  );

  const transferWorkspaceOwnership = useCallback(
    async (workspaceId: string, newOwnerId: string): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => transferWorkspaceOwnershipAction(workspaceId, newOwnerId));
    },
    [runRemote],
  );

  const saveWorkspaceWallet = useCallback(
    async (
      workspaceId: string,
      input: WorkspaceWalletFormInput,
      id?: string,
    ): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => saveWorkspaceWalletAction(workspaceId, input, id));
    },
    [runRemote],
  );

  const archiveWorkspaceWallet = useCallback(
    async (id: string, archived: boolean): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => archiveWorkspaceWalletAction(id, archived));
    },
    [runRemote],
  );

  const deleteWorkspaceWallet = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => deleteWorkspaceWalletAction(id));
    },
    [runRemote],
  );

  const setDefaultWorkspaceWallet = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => setDefaultWorkspaceWalletAction(id));
    },
    [runRemote],
  );

  const saveWorkspaceCategory = useCallback(
    async (
      workspaceId: string,
      input: CategoryFormInput,
      id?: string,
    ): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => saveWorkspaceCategoryAction(workspaceId, input, id));
    },
    [runRemote],
  );

  const archiveWorkspaceCategory = useCallback(
    async (id: string, archived: boolean): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => archiveWorkspaceCategoryAction(id, archived));
    },
    [runRemote],
  );

  const deleteWorkspaceCategory = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => deleteWorkspaceCategoryAction(id));
    },
    [runRemote],
  );

  const createWorkspaceTransaction = useCallback(
    async (
      workspaceId: string,
      input: WorkspaceTransactionFormInput,
      options?: { idempotencyKey?: string },
    ): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => createWorkspaceTransactionAction(workspaceId, input, options));
    },
    [runRemote],
  );

  const updateWorkspaceTransaction = useCallback(
    async (id: string, input: WorkspaceTransactionFormInput): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => updateWorkspaceTransactionAction(id, input));
    },
    [runRemote],
  );

  const deleteWorkspaceTransaction = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => deleteWorkspaceTransactionAction(id));
    },
    [runRemote],
  );

  const approveWorkspaceTransaction = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => approveWorkspaceTransactionAction(id));
    },
    [runRemote],
  );

  const rejectWorkspaceTransaction = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (!SUPABASE_AUTH_ENABLED) return WORKSPACE_UNAVAILABLE;
      return runRemote(() => rejectWorkspaceTransactionAction(id));
    },
    [runRemote],
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      store,
      ready,
      storeError,
      reloadStore,
      refreshPlan,
      session,
      authReady,
      authMode: SUPABASE_AUTH_ENABLED ? "supabase" : "local",
      plan,
      entitlements,
      period,
      setPeriod,
      shiftPeriod,
      login,
      loginWithGoogle,
      loginWithGoogleIdToken,
      register,
      resendVerification,
      sendEmailVerification,
      verifyEmailOtp,
      logout,
      requestPasswordReset,
      resetPassword,
      updateProfile,
      setHideBalances,
      togglePrivacy,
      completeOnboarding,
      loadDemoData,
      clearDemoData,
      importBackup,
      deleteAccount,
      saveTransaction,
      deleteTransaction,
      saveWallet,
      setWalletBalance,
      archiveWallet,
      deleteWallet,
      setDefaultWallet,
      saveCategory,
      archiveCategory,
      deleteCategory,
      saveAsset,
      addValuation,
      deleteAsset,
      saveGoal,
      archiveGoal,
      deleteGoal,
      saveBudget,
      deleteBudget,
      saveReminder,
      setReminderActive,
      deleteReminder,
      createTelegramLinkCode,
      getTelegramLinkCode,
      unlinkTelegram,
      addContribution,
      deleteContribution,
      savePortfolioTransaction,
      deletePortfolioTransaction,
      saveDividend,
      deleteDividend,
      addWatchlist,
      removeWatchlist,
      applyQuotes,
      applyGoldQuote,
      applyPriceHistory,
      createConversation,
      appendMessage,
      deleteConversation,
      createWorkspace,
      updateWorkspace,
      archiveWorkspace,
      createWorkspaceInvite,
      revokeWorkspaceInvite,
      previewWorkspaceInvite,
      acceptWorkspaceInvite,
      updateWorkspaceMemberRole,
      removeWorkspaceMember,
      transferWorkspaceOwnership,
      saveWorkspaceWallet,
      archiveWorkspaceWallet,
      deleteWorkspaceWallet,
      setDefaultWorkspaceWallet,
      saveWorkspaceCategory,
      archiveWorkspaceCategory,
      deleteWorkspaceCategory,
      createWorkspaceTransaction,
      updateWorkspaceTransaction,
      deleteWorkspaceTransaction,
      approveWorkspaceTransaction,
      rejectWorkspaceTransaction,
    }),
    [
      store,
      ready,
      storeError,
      reloadStore,
      refreshPlan,
      session,
      authReady,
      plan,
      entitlements,
      period,
      setPeriod,
      shiftPeriod,
      login,
      loginWithGoogle,
      loginWithGoogleIdToken,
      register,
      resendVerification,
      sendEmailVerification,
      verifyEmailOtp,
      logout,
      requestPasswordReset,
      resetPassword,
      updateProfile,
      setHideBalances,
      togglePrivacy,
      completeOnboarding,
      loadDemoData,
      clearDemoData,
      importBackup,
      deleteAccount,
      saveTransaction,
      deleteTransaction,
      saveWallet,
      setWalletBalance,
      archiveWallet,
      deleteWallet,
      setDefaultWallet,
      saveCategory,
      archiveCategory,
      deleteCategory,
      saveAsset,
      addValuation,
      deleteAsset,
      saveGoal,
      archiveGoal,
      deleteGoal,
      saveBudget,
      deleteBudget,
      saveReminder,
      setReminderActive,
      deleteReminder,
      createTelegramLinkCode,
      getTelegramLinkCode,
      unlinkTelegram,
      addContribution,
      deleteContribution,
      savePortfolioTransaction,
      deletePortfolioTransaction,
      saveDividend,
      deleteDividend,
      addWatchlist,
      removeWatchlist,
      applyQuotes,
      applyGoldQuote,
      applyPriceHistory,
      createConversation,
      appendMessage,
      deleteConversation,
      createWorkspace,
      updateWorkspace,
      archiveWorkspace,
      createWorkspaceInvite,
      revokeWorkspaceInvite,
      previewWorkspaceInvite,
      acceptWorkspaceInvite,
      updateWorkspaceMemberRole,
      removeWorkspaceMember,
      transferWorkspaceOwnership,
      saveWorkspaceWallet,
      archiveWorkspaceWallet,
      deleteWorkspaceWallet,
      setDefaultWorkspaceWallet,
      saveWorkspaceCategory,
      archiveWorkspaceCategory,
      deleteWorkspaceCategory,
      createWorkspaceTransaction,
      updateWorkspaceTransaction,
      deleteWorkspaceTransaction,
      approveWorkspaceTransaction,
      rejectWorkspaceTransaction,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useStore harus dipakai di dalam StoreProvider");
  return context;
}

export type { PaymentMethod, TransactionType, WalletType };
