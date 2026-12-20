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
import type {
  ActionResult,
  AiConversation,
  AiMessage,
  AppStore,
  Asset,
  AssetCategory,
  Category,
  GoldQuote,
  PaymentMethod,
  PortfolioTransaction,
  Profile,
  SavingGoal,
  StockPriceBar,
  Transaction,
  TransactionType,
  Wallet,
  WalletType,
  YearMonth,
} from "./types";
import { createDefaultCategories, createDemoStore, createEmptyStore } from "./seed";
import { D, getNetWorthBreakdown, recalcWalletBalances, roundMoney } from "./finance";
import { calculatePortfolio, getPortfolioSnapshotToday, validatePortfolio } from "./portfolio";
import { currentYearMonth, datePart, dateToOccurredAt, formatRupiah, isFutureDate, todayISO } from "./format";
import {
  ASSET_CATEGORIES,
  isValidEmail,
  isPositiveAmount,
  passwordIssue,
  transactionSchema,
  validateReceiptDataUrl,
  WALLET_TYPES,
  type AssetFormInput,
  type CategoryFormInput,
  type ContributionFormInput,
  type DividendFormInput,
  type GoalFormInput,
  type PortfolioTransactionFormInput,
  type TransactionFormInput,
  type WalletFormInput,
} from "./validation";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "./supabase/client";
import { authCallbackUrl, mapAuthError, sessionFromUser } from "./supabase/auth";

const STORE_KEY = "catatduit.store.v1";
const SESSION_KEY = "catatduit.session.v1";
const SUPABASE_AUTH_ENABLED = isSupabaseConfigured();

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

interface StoreContextValue {
  store: AppStore;
  ready: boolean;
  session: Session | null;
  authReady: boolean;
  authMode: AuthMode;
  period: YearMonth;
  setPeriod: (period: YearMonth) => void;
  shiftPeriod: (offset: number) => void;
  login: (email: string, password: string) => Promise<ActionResult>;
  loginDemo: () => ActionResult;
  register: (name: string, email: string, password: string) => Promise<ActionResult>;
  logout: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<ActionResult>;
  resetPassword: (password: string, currentPassword?: string) => Promise<ActionResult>;
  updateProfile: (patch: Partial<Pick<Profile, "full_name" | "email" | "avatar_url">>) => ActionResult;
  setHideBalances: (value: boolean) => void;
  togglePrivacy: () => void;
  completeOnboarding: () => void;
  loadDemoData: () => ActionResult;
  clearDemoData: () => ActionResult;
  deleteAccount: () => Promise<ActionResult>;
  saveTransaction: (
    input: TransactionFormInput,
    options?: { id?: string; idempotencyKey?: string; allowNegative?: boolean },
  ) => ActionResult;
  deleteTransaction: (id: string) => ActionResult;
  saveWallet: (input: WalletFormInput, id?: string) => ActionResult;
  archiveWallet: (id: string, archived: boolean) => ActionResult;
  deleteWallet: (id: string) => ActionResult;
  setDefaultWallet: (id: string) => ActionResult;
  saveCategory: (input: CategoryFormInput, id?: string) => ActionResult;
  archiveCategory: (id: string, archived: boolean) => ActionResult;
  deleteCategory: (id: string) => ActionResult;
  saveAsset: (input: AssetFormInput, id?: string) => ActionResult;
  addValuation: (assetId: string, value: number, valuedAt: string, note: string) => ActionResult;
  deleteAsset: (id: string) => ActionResult;
  saveGoal: (input: GoalFormInput, id?: string) => ActionResult;
  archiveGoal: (id: string, archived: boolean) => ActionResult;
  deleteGoal: (id: string) => ActionResult;
  addContribution: (goalId: string, input: ContributionFormInput, id?: string) => ActionResult;
  deleteContribution: (id: string) => ActionResult;
  savePortfolioTransaction: (input: PortfolioTransactionFormInput, id?: string) => ActionResult;
  deletePortfolioTransaction: (id: string) => ActionResult;
  saveDividend: (input: DividendFormInput, id?: string) => ActionResult;
  deleteDividend: (id: string) => ActionResult;
  addWatchlist: (symbol: string, note: string) => ActionResult;
  removeWatchlist: (id: string) => ActionResult;
  applyQuotes: (quotes: QuoteUpdate[]) => void;
  applyGoldQuote: (quote: GoldQuote) => void;
  applyPriceHistory: (bars: StockPriceBar[]) => void;
  createConversation: (title: string) => string;
  appendMessage: (conversationId: string, message: Omit<AiMessage, "id" | "created_at">) => string | null;
  deleteConversation: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function uid(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeStore(raw: unknown): AppStore | null {
  if (!raw || typeof raw !== "object") return null;
  const parsed = raw as Partial<AppStore>;
  if (!parsed.profile || !Array.isArray(parsed.wallets)) return null;
  const base = createEmptyStore();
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
    stocks: parsed.stocks && parsed.stocks.length > 0 ? parsed.stocks : base.stocks,
    stock_price_history: parsed.stock_price_history ?? [],
    gold_price: parsed.gold_price ?? null,
    portfolio_transactions: parsed.portfolio_transactions ?? [],
    watchlist: parsed.watchlist ?? [],
    dividends: parsed.dividends ?? [],
    net_worth_snapshots: parsed.net_worth_snapshots ?? [],
    portfolio_snapshots: parsed.portfolio_snapshots ?? [],
    ai_conversations: parsed.ai_conversations ?? [],
  };
  recalcWalletBalances(store);
  return store;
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
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [period, setPeriodState] = useState<YearMonth>(() => currentYearMonth());

  useEffect(() => {
    let loaded: AppStore | null = null;
    try {
      const raw = window.localStorage.getItem(STORE_KEY);
      if (raw) loaded = normalizeStore(JSON.parse(raw));
    } catch {
      loaded = null;
    }
    if (!loaded) loaded = createEmptyStore();
    storeRef.current = loaded;
    // Sinkronisasi awal dari localStorage setelah mount; tidak bisa dilakukan saat render (SSR).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStore(loaded);
    setReady(true);

    if (SUPABASE_AUTH_ENABLED) {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        setAuthReady(true);
        return;
      }
      let active = true;
      const { data: listener } = supabase.auth.onAuthStateChange((_event, authSession) => {
        if (!active) return;
        setSession(sessionFromUser(authSession?.user ?? null));
        setAuthReady(true);
      });
      void supabase.auth.getSession().then(({ data }) => {
        if (!active) return;
        setSession(sessionFromUser(data.session?.user ?? null));
        setAuthReady(true);
      });
      return () => {
        active = false;
        listener.subscription.unsubscribe();
      };
    }

    try {
      const rawSession = window.localStorage.getItem(SESSION_KEY);
      if (rawSession) {
        const parsed = JSON.parse(rawSession) as Session;
        if (parsed && typeof parsed.email === "string") setSession(parsed);
      }
    } catch {
      setSession(null);
    }
    setAuthReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch {
      toast.error("Penyimpanan browser penuh. Hapus lampiran besar atau data lama.");
    }
  }, [store, ready]);

  useEffect(() => {
    if (!authReady || SUPABASE_AUTH_ENABLED) return;
    try {
      if (session) window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else window.localStorage.removeItem(SESSION_KEY);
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

  const setPeriod = useCallback((next: YearMonth) => {
    setPeriodState(next);
  }, []);

  const shiftPeriod = useCallback((offset: number) => {
    setPeriodState((prev) => {
      const date = new Date(prev.year, prev.month - 1 + offset, 1);
      return { year: date.getFullYear(), month: date.getMonth() + 1 };
    });
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<ActionResult> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) return { ok: false, error: "Format email tidak valid." };
    if (!password) return { ok: false, error: "Kata sandi wajib diisi." };

    if (SUPABASE_AUTH_ENABLED) {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { ok: false, error: "Layanan autentikasi belum tersedia." };
      const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
      if (error) return { ok: false, error: mapAuthError(error) };
      const nextSession = sessionFromUser(data.user);
      if (!nextSession) return { ok: false, error: mapAuthError(null) };
      setSession(nextSession);
      return { ok: true };
    }

    if (password.length < 8) return { ok: false, error: "Kata sandi minimal 8 karakter." };
    const name = storeRef.current.profile.full_name || cleanEmail.split("@")[0];
    setSession({ name, email: cleanEmail });
    return { ok: true };
  }, []);

  const loginDemo = useCallback((): ActionResult => {
    if (SUPABASE_AUTH_ENABLED) {
      return { ok: false, error: "Akun demo lokal hanya tersedia saat mode lokal aktif." };
    }
    const demo = createDemoStore();
    storeRef.current = demo;
    setStore(demo);
    setSession({ name: demo.profile.full_name, email: demo.profile.email });
    return { ok: true };
  }, []);

  const register = useCallback(async (name: string, email: string, password: string): Promise<ActionResult> => {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (cleanName.length < 2) return { ok: false, error: "Nama minimal 2 karakter." };
    if (!isValidEmail(cleanEmail)) return { ok: false, error: "Format email tidak valid." };
    const issue = passwordIssue(password);
    if (issue) return { ok: false, error: issue };

    if (SUPABASE_AUTH_ENABLED) {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { ok: false, error: "Layanan autentikasi belum tersedia." };
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { full_name: cleanName },
          emailRedirectTo: authCallbackUrl("/onboarding"),
        },
      });
      if (error) return { ok: false, error: mapAuthError(error) };
      const alreadyRegistered =
        Boolean(data.user) && Array.isArray(data.user?.identities) && data.user.identities.length === 0;
      if (alreadyRegistered) {
        return {
          ok: true,
          pending: true,
          message: "Jika email belum terdaftar, tautan konfirmasi telah dikirim. Cek kotak masuk email Anda lalu masuk.",
        };
      }
      if (!data.session) {
        return {
          ok: true,
          pending: true,
          message: "Tautan konfirmasi telah dikirim ke email Anda. Buka tautan tersebut sebelum masuk.",
        };
      }
      const fresh = createEmptyStore(cleanName);
      fresh.profile.email = cleanEmail;
      fresh.profile.onboarding_completed = false;
      storeRef.current = fresh;
      setStore(fresh);
      setSession(sessionFromUser(data.user) ?? { name: cleanName, email: cleanEmail });
      return { ok: true };
    }

    const fresh = createEmptyStore(cleanName);
    fresh.profile.email = cleanEmail;
    fresh.profile.onboarding_completed = false;
    storeRef.current = fresh;
    setStore(fresh);
    setSession({ name: cleanName, email: cleanEmail });
    return { ok: true };
  }, []);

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
    }
    setSession(null);
    setPeriodState(currentYearMonth());
  }, []);

  const requestPasswordReset = useCallback(async (email: string): Promise<ActionResult> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) return { ok: false, error: "Format email tidak valid." };
    if (SUPABASE_AUTH_ENABLED) {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { ok: false, error: "Layanan autentikasi belum tersedia." };
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: authCallbackUrl("/reset-password"),
      });
      if (error) return { ok: false, error: mapAuthError(error) };
    }
    return {
      ok: true,
      message: "Jika email terdaftar, tautan reset kata sandi akan dikirim.",
    };
  }, []);

  const resetPassword = useCallback(async (password: string, currentPassword?: string): Promise<ActionResult> => {
    const issue = passwordIssue(password);
    if (issue) return { ok: false, error: issue };
    if (SUPABASE_AUTH_ENABLED) {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { ok: false, error: "Layanan autentikasi belum tersedia." };
      if (currentPassword !== undefined) {
        const { data: userData, error: userError } = await supabase.auth.getUser();
        const email = userData.user?.email;
        if (userError || !email) return { ok: false, error: "Sesi Anda sudah berakhir. Silakan masuk kembali." };
        const { error: verifyError } = await supabase.auth.signInWithPassword({ email, password: currentPassword });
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
    return { ok: true, message: "Kata sandi berhasil diperbarui." };
  }, []);

  const updateProfile = useCallback(
    (patch: Partial<Pick<Profile, "full_name" | "email" | "avatar_url">>): ActionResult => {
      if (patch.full_name !== undefined && patch.full_name.trim().length < 2) {
        return { ok: false, error: "Nama minimal 2 karakter." };
      }
      if (patch.email !== undefined && !isValidEmail(patch.email)) {
        return { ok: false, error: "Format email tidak valid." };
      }
      mutate((draft) => {
        if (patch.full_name !== undefined) draft.profile.full_name = patch.full_name.trim();
        if (patch.email !== undefined) draft.profile.email = patch.email.trim().toLowerCase();
        if (patch.avatar_url !== undefined) draft.profile.avatar_url = patch.avatar_url;
      });
      if (patch.full_name !== undefined) {
        const cleanName = patch.full_name.trim();
        if (SUPABASE_AUTH_ENABLED) {
          const supabase = getSupabaseBrowserClient();
          if (supabase) {
            void supabase.auth.updateUser({ data: { full_name: cleanName } }).catch(() => undefined);
          }
        }
        if (session) setSession({ ...session, name: cleanName });
      }
      return { ok: true, message: "Profil diperbarui." };
    },
    [mutate, session],
  );

  const setHideBalances = useCallback(
    (value: boolean) => {
      mutate((draft) => {
        draft.profile.hide_balances = value;
      });
    },
    [mutate],
  );

  const togglePrivacy = useCallback(() => {
    mutate((draft) => {
      draft.profile.hide_balances = !draft.profile.hide_balances;
    });
  }, [mutate]);

  const completeOnboarding = useCallback(() => {
    mutate((draft) => {
      draft.profile.onboarding_completed = true;
    });
  }, [mutate]);

  const loadDemoData = useCallback((): ActionResult => {
    const demo = createDemoStore();
    const current = storeRef.current;
    demo.profile = {
      ...demo.profile,
      full_name: current.profile.full_name && current.profile.full_name !== "Pengguna Baru" ? current.profile.full_name : demo.profile.full_name,
      email: current.profile.email || demo.profile.email,
      hide_balances: current.profile.hide_balances,
      onboarding_completed: true,
    };
    storeRef.current = demo;
    setStore(demo);
    setSession((prev) => prev ?? { name: demo.profile.full_name, email: demo.profile.email });
    return { ok: true, message: "Data contoh dimuat." };
  }, []);

  const clearDemoData = useCallback((): ActionResult => {
    const current = storeRef.current;
    const fresh = createEmptyStore(current.profile.full_name);
    fresh.profile = { ...current.profile, onboarding_completed: true };
    fresh.is_demo = false;
    storeRef.current = fresh;
    setStore(fresh);
    return { ok: true, message: "Data contoh dihapus." };
  }, []);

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
    }
    const fresh = createEmptyStore("Pengguna Baru");
    storeRef.current = fresh;
    setStore(fresh);
    setSession(null);
    setPeriodState(currentYearMonth());
    return {
      ok: true,
      message: SUPABASE_AUTH_ENABLED ? "Akun dan seluruh data Anda telah dihapus." : "Akun dan seluruh data lokal dihapus.",
    };
  }, []);

  const saveTransaction = useCallback<StoreContextValue["saveTransaction"]>(
    (input, options) => {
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
    [mutate],
  );

  const deleteTransaction = useCallback(
    (id: string): ActionResult => {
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
    [mutate],
  );

  const saveWallet = useCallback(
    (input: WalletFormInput, id?: string): ActionResult => {
      const name = input.name.trim();
      if (name.length < 1) return { ok: false, error: "Nama dompet wajib diisi." };
      if (name.length > 60) return { ok: false, error: "Nama dompet maksimal 60 karakter." };
      if (!(WALLET_TYPES as readonly string[]).includes(input.type)) return { ok: false, error: "Jenis dompet tidak valid." };
      if (!Number.isFinite(input.initial_balance) || input.initial_balance < 0) {
        return { ok: false, error: "Saldo awal tidak boleh negatif." };
      }
      const last4 = (input.account_number_last4 ?? "").trim();
      if (last4 && !/^\d{4}$/.test(last4)) return { ok: false, error: "Nomor rekening hanya boleh 4 digit terakhir." };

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
          wallet.account_number_last4 = last4 || undefined;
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
            account_number_last4: last4 || undefined,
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
    [mutate],
  );

  const archiveWallet = useCallback(
    (id: string, archived: boolean): ActionResult => {
      const draft = storeRef.current;
      const wallet = draft.wallets.find((item) => item.id === id);
      if (!wallet) return { ok: false, error: "Dompet tidak ditemukan." };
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
    [mutate],
  );

  const deleteWallet = useCallback(
    (id: string): ActionResult => {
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
    [mutate],
  );

  const setDefaultWallet = useCallback(
    (id: string): ActionResult => {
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
    [mutate],
  );

  const saveCategory = useCallback(
    (input: CategoryFormInput, id?: string): ActionResult => {
      const name = input.name.trim();
      if (name.length < 1) return { ok: false, error: "Nama kategori wajib diisi." };
      if (name.length > 40) return { ok: false, error: "Nama kategori maksimal 40 karakter." };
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
    [mutate],
  );

  const archiveCategory = useCallback(
    (id: string, archived: boolean): ActionResult => {
      if (!storeRef.current.categories.some((cat) => cat.id === id)) {
        return { ok: false, error: "Kategori tidak ditemukan." };
      }
      mutate((next) => {
        const category = next.categories.find((cat) => cat.id === id);
        if (category) category.is_archived = archived;
      });
      return { ok: true, message: archived ? "Kategori diarsipkan." : "Kategori diaktifkan kembali." };
    },
    [mutate],
  );

  const deleteCategory = useCallback(
    (id: string): ActionResult => {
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
    [mutate],
  );

  const saveAsset = useCallback(
    (input: AssetFormInput, id?: string): ActionResult => {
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
    [mutate],
  );

  const addValuation = useCallback(
    (assetId: string, value: number, valuedAt: string, note: string): ActionResult => {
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
    [mutate],
  );

  const deleteAsset = useCallback(
    (id: string): ActionResult => {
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
    [mutate],
  );

  const saveGoal = useCallback(
    (input: GoalFormInput, id?: string): ActionResult => {
      const name = input.name.trim();
      if (name.length < 1) return { ok: false, error: "Nama target wajib diisi." };
      if (!isPositiveAmount(input.target_amount)) return { ok: false, error: "Target nominal harus lebih dari 0." };
      if (input.start_date && isFutureDate(input.start_date)) return { ok: false, error: "Tanggal mulai tidak boleh di masa depan." };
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
    [mutate],
  );

  const archiveGoal = useCallback(
    (id: string, archived: boolean): ActionResult => {
      const draft = storeRef.current;
      const goal = draft.saving_goals.find((item) => item.id === id);
      if (!goal) return { ok: false, error: "Target tidak ditemukan." };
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
    [mutate],
  );

  const deleteGoal = useCallback(
    (id: string): ActionResult => {
      if (!storeRef.current.saving_goals.some((goal) => goal.id === id)) {
        return { ok: false, error: "Target tidak ditemukan." };
      }
      mutate((next) => {
        next.saving_goals = next.saving_goals.filter((goal) => goal.id !== id);
        next.goal_contributions = next.goal_contributions.filter((item) => item.goal_id !== id);
      });
      return { ok: true, message: "Target dan riwayat kontribusinya dihapus." };
    },
    [mutate],
  );

  const addContribution = useCallback(
    (goalId: string, input: ContributionFormInput, id?: string): ActionResult => {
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
    [mutate],
  );

  const deleteContribution = useCallback(
    (id: string): ActionResult => {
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
    [mutate],
  );

  const savePortfolioTransaction = useCallback(
    (input: PortfolioTransactionFormInput, id?: string): ActionResult => {
      const draft = storeRef.current;
      const symbol = input.symbol.trim().toUpperCase();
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

      const nextTx: PortfolioTransaction = {
        id: old?.id ?? uid("ptx"),
        symbol,
        type: input.type,
        lots: input.lots,
        price_per_share: roundMoney(D(input.price_per_share)),
        fee: roundMoney(D(input.fee)),
        transaction_date: datePart(input.transaction_date),
        note: input.note.trim(),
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
        syncTodaySnapshots(next);
      });
      return { ok: true, id: nextTx.id, message: old ? "Transaksi portofolio diperbarui." : "Transaksi portofolio disimpan." };
    },
    [mutate],
  );

  const deletePortfolioTransaction = useCallback(
    (id: string): ActionResult => {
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
        syncTodaySnapshots(next);
      });
      return { ok: true, message: "Transaksi portofolio dihapus." };
    },
    [mutate],
  );

  const saveDividend = useCallback(
    (input: DividendFormInput, id?: string): ActionResult => {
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
    [mutate],
  );

  const deleteDividend = useCallback(
    (id: string): ActionResult => {
      if (!storeRef.current.dividends.some((item) => item.id === id)) {
        return { ok: false, error: "Dividen tidak ditemukan." };
      }
      mutate((next) => {
        next.dividends = next.dividends.filter((item) => item.id !== id);
        syncTodaySnapshots(next);
      });
      return { ok: true, message: "Dividen dihapus." };
    },
    [mutate],
  );

  const addWatchlist = useCallback(
    (symbol: string, note: string): ActionResult => {
      const draft = storeRef.current;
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
    [mutate],
  );

  const removeWatchlist = useCallback(
    (id: string): ActionResult => {
      if (!storeRef.current.watchlist.some((item) => item.id === id)) {
        return { ok: false, error: "Item watchlist tidak ditemukan." };
      }
      mutate((next) => {
        next.watchlist = next.watchlist.filter((item) => item.id !== id);
      });
      return { ok: true, message: "Saham dihapus dari watchlist." };
    },
    [mutate],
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
    [mutate],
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
    (title: string): string => {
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
    [mutate],
  );

  const appendMessage = useCallback(
    (conversationId: string, message: Omit<AiMessage, "id" | "created_at">): string | null => {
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
    (id: string) => {
      mutate((next) => {
        next.ai_conversations = next.ai_conversations.filter((conv) => conv.id !== id);
      });
    },
    [mutate],
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      store,
      ready,
      session,
      authReady,
      authMode: SUPABASE_AUTH_ENABLED ? "supabase" : "local",
      period,
      setPeriod,
      shiftPeriod,
      login,
      loginDemo,
      register,
      logout,
      requestPasswordReset,
      resetPassword,
      updateProfile,
      setHideBalances,
      togglePrivacy,
      completeOnboarding,
      loadDemoData,
      clearDemoData,
      deleteAccount,
      saveTransaction,
      deleteTransaction,
      saveWallet,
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
    }),
    [
      store,
      ready,
      session,
      authReady,
      period,
      setPeriod,
      shiftPeriod,
      login,
      loginDemo,
      register,
      logout,
      requestPasswordReset,
      resetPassword,
      updateProfile,
      setHideBalances,
      togglePrivacy,
      completeOnboarding,
      loadDemoData,
      clearDemoData,
      deleteAccount,
      saveTransaction,
      deleteTransaction,
      saveWallet,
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
