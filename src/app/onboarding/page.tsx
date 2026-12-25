"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowUpRight, Check, Loader2 } from "lucide-react";
import { LogoMark } from "@/components/logo";
import { toast } from "sonner";
import { Field, SegmentedControl } from "@/components/controls";
import { ModernSelect } from "@/components/modern-select";
import { InlineError } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useStore } from "@/lib/store";
import { needsEmailVerification, safeNextPath } from "@/lib/supabase/auth";
import { formatMoneyInput, formatRupiah, parseAmount, parseBalanceInput, todayISO } from "@/lib/format";
import { WALLET_TYPE_LABELS, WALLET_TYPES, type WalletFormInput } from "@/lib/validation";
import type { TransactionType, WalletType } from "@/lib/types";

const WALLET_DEFAULTS: Record<WalletType, { color: string; icon: string }> = {
  bank: { color: "#3B82F6", icon: "landmark" },
  ewallet: { color: "#06B6D4", icon: "smartphone" },
  cash: { color: "#F59E0B", icon: "banknote" },
  investment: { color: "#10B981", icon: "line-chart" },
  marketplace: { color: "#8B5CF6", icon: "store" },
  other: { color: "#94A3B8", icon: "wallet" },
};

const STEPS = ["Profil", "Dompet", "Transaksi"];

export default function OnboardingPage() {
  const router = useRouter();
  const {
    store,
    ready,
    session,
    authReady,
    authMode,
    storeError,
    reloadStore,
    updateProfile,
    saveWallet,
    saveTransaction,
    completeOnboarding,
  } = useStore();

  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [walletName, setWalletName] = useState("");
  const [walletType, setWalletType] = useState<WalletType>("bank");
  const [walletInstitution, setWalletInstitution] = useState("");
  const [walletBalance, setWalletBalance] = useState("0");
  const [txType, setTxType] = useState<TransactionType>("expense");
  const [txAmount, setTxAmount] = useState("");
  const [txCategoryId, setTxCategoryId] = useState("");
  const [txWalletId, setTxWalletId] = useState("");
  const [txDescription, setTxDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedWalletId, setSavedWalletId] = useState<string | null>(null);
  const [nextPath, setNextPath] = useState<string | null>(null);
  const nextSuffix = nextPath ? `?next=${encodeURIComponent(nextPath)}` : "";

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNextPath(safeNextPath(params.get("next")));
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!session) {
      router.replace(`/login${nextSuffix}`);
      return;
    }
    if (ready && store.profile.onboarding_completed) {
      router.replace(
        needsEmailVerification(authMode, store.profile.email_verified_at)
          ? `/verify-email${nextSuffix}`
          : (nextPath ?? "/dashboard"),
      );
    }
  }, [
    authReady,
    ready,
    authMode,
    session,
    store.profile.onboarding_completed,
    store.profile.email_verified_at,
    nextPath,
    nextSuffix,
    router,
  ]);

  useEffect(() => {
    if (!ready) return;
    if (!name) {
      // Nama awal diisi sekali dari profil setelah data lokal selesai dimuat.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setName(store.profile.full_name === "Pengguna Baru" ? "" : store.profile.full_name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    if (!ready || savedWalletId) return;
    const existing = store.wallets.find((wallet) => !wallet.is_archived);
    if (!existing) return;
    // Lanjutkan dompet yang sudah sempat dibuat saat onboarding agar tidak dianggap duplikat.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSavedWalletId(existing.id);
    setWalletName((prev) => prev || existing.name);
    setWalletType(existing.type);
    setWalletInstitution((prev) => prev || existing.institution || "");
    setWalletBalance((prev) => (prev && prev !== "0" ? prev : formatMoneyInput(String(existing.initial_balance))));
  }, [ready, savedWalletId, store.wallets]);

  const activeWallets = store.wallets.filter((wallet) => !wallet.is_archived);
  const categories = store.categories.filter(
    (category) => category.type === (txType === "transfer" ? "expense" : txType) && !category.is_archived,
  );

  if (!authReady || !session) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg p-6">
        <div className="w-full max-w-lg space-y-3">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!ready && storeError) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg p-6">
        <div className="card-panel w-full max-w-md space-y-4 p-6 text-center">
          <div className="space-y-1">
            <h1 className="text-base font-semibold text-ink">Data keuangan gagal dimuat</h1>
            <p role="alert" className="text-sm text-muted-foreground">
              {storeError}
            </p>
          </div>
          <Button type="button" className="h-11 w-full rounded-xl" onClick={() => void reloadStore()}>
            Coba lagi
          </Button>
        </div>
      </div>
    );
  }

  if (!ready || store.profile.onboarding_completed) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg p-6">
        <div className="w-full max-w-lg space-y-3">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  const handleStep1 = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    setSaving(true);
    const result = await updateProfile({ full_name: name });
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Nama tidak valid.");
      return;
    }
    setStep(2);
  };

  const handleStep2 = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    const cleanName = walletName.trim();
    if (!cleanName) {
      setError("Nama dompet wajib diisi.");
      return;
    }
    const balance = parseBalanceInput(walletBalance);
    if (balance === null) {
      setError("Saldo awal tidak valid. Contoh: 0, 500rb, 2jt.");
      return;
    }
    setSaving(true);
    const input: WalletFormInput = {
      name: cleanName,
      type: walletType,
      institution: walletInstitution.trim() || undefined,
      initial_balance: balance,
      color: WALLET_DEFAULTS[walletType].color,
      icon: WALLET_DEFAULTS[walletType].icon,
    };
    const result = await saveWallet(input, savedWalletId ?? undefined);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Dompet gagal disimpan.");
      return;
    }
    if (result.id) setSavedWalletId(result.id);
    const firstCategory = store.categories.find((category) => category.type === "expense" && !category.is_archived);
    setTxWalletId(result.id ?? "");
    setTxCategoryId(firstCategory?.id ?? "");
    setTxType("expense");
    toast.success("Dompet pertama ditambahkan.");
    setStep(3);
  };

  const handleStep3 = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    const amount = parseAmount(txAmount);
    if (amount === null) {
      setError("Nominal tidak valid. Contoh: 25000, 25rb, 1,5jt.");
      return;
    }
    if (!txWalletId) {
      setError("Pilih dompet.");
      return;
    }
    if (txType !== "transfer" && !txCategoryId) {
      setError("Pilih kategori.");
      return;
    }
    if (!txDescription.trim()) {
      setError("Deskripsi wajib diisi.");
      return;
    }
    setSaving(true);
    const result = await saveTransaction({
      type: txType,
      amount,
      date: todayISO(),
      wallet_id: txWalletId,
      category_id: txCategoryId,
      to_wallet_id: null,
      description: txDescription.trim(),
      payment_method: "bank_transfer",
      receipt_data_url: null,
      receipt_name: null,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Transaksi gagal disimpan.");
      return;
    }
    const done = await completeOnboarding();
    if (!done.ok) {
      setError(done.error ?? "Onboarding gagal diselesaikan.");
      return;
    }
    toast.success("Onboarding selesai. Transaksi pertama tercatat.");
    router.replace(
      needsEmailVerification(authMode, store.profile.email_verified_at)
        ? `/verify-email${nextSuffix}`
        : (nextPath ?? "/dashboard"),
    );
  };

  const finishWithoutTransaction = async () => {
    if (saving) return;
    setSaving(true);
    const result = await completeOnboarding();
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Onboarding gagal diselesaikan.");
      return;
    }
    toast.success("Onboarding selesai.");
    router.replace(
      needsEmailVerification(authMode, store.profile.email_verified_at)
        ? `/verify-email${nextSuffix}`
        : (nextPath ?? "/dashboard"),
    );
  };

  return (
    <div className="flex min-h-dvh flex-col items-center bg-bg px-4 py-8 text-ink sm:py-12">
      <div className="mb-6 flex items-center gap-2.5">
        <LogoMark className="size-10" />
        <span className="text-xl font-extrabold tracking-tight">
          Pantau<span className="text-primary">Duit</span>
        </span>
      </div>

      <div className="w-full max-w-lg space-y-4">
        <ol className="grid grid-cols-3 gap-1.5 sm:gap-2" aria-label="Langkah onboarding">
          {STEPS.map((label, index) => {
            const number = index + 1;
            const active = step === number;
            const done = step > number;
            return (
              <li
                key={label}
                aria-current={active ? "step" : undefined}
                className={`flex min-w-0 items-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-medium sm:gap-2 sm:px-3 ${
                  active
                    ? "border-primary/40 bg-primary/15 text-primary"
                    : done
                      ? "border-primary/25 bg-surface text-primary"
                      : "border-line bg-surface text-muted-foreground"
                }`}
              >
                <span className="flex size-5 items-center justify-center rounded-full bg-surface-2 text-xs">
                  {done ? <Check className="size-3" aria-hidden="true" /> : number}
                </span>
                <span className="truncate">{label}</span>
              </li>
            );
          })}
        </ol>

        <div className="card-panel space-y-5 p-4 sm:p-6">
          {step === 1 ? (
            <>
              <h1 className="text-xl font-bold tracking-tight">Profil</h1>
              <form onSubmit={(event) => void handleStep1(event)} className="space-y-4" noValidate>
                <Field label="Nama yang ditampilkan" htmlFor="onboarding-name">
                  <Input
                    id="onboarding-name"
                    autoComplete="name"
                    placeholder="Contoh: Raka"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                  />
                </Field>
                {error ? <InlineError message={error} /> : null}
                <Button type="submit" className="h-11 w-full rounded-xl text-sm font-semibold" disabled={saving}>
                  {saving ? "Menyimpan..." : "Lanjut"}
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Button>
              </form>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <h1 className="text-xl font-bold tracking-tight">Dompet</h1>
              <form onSubmit={(event) => void handleStep2(event)} className="space-y-4" noValidate>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Nama dompet" htmlFor="onboarding-wallet-name">
                    <Input
                      id="onboarding-wallet-name"
                      placeholder="Contoh: BCA"
                      value={walletName}
                      onChange={(event) => setWalletName(event.target.value)}
                      className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                    />
                  </Field>
                  <Field label="Jenis dompet" htmlFor="onboarding-wallet-type">
                    <ModernSelect
                      id="onboarding-wallet-type"
                      className="h-11"
                      value={walletType}
                      ariaLabel="Jenis dompet"
                      onChange={(next) => setWalletType(next as WalletType)}
                      options={WALLET_TYPES.map((type) => ({ value: type, label: WALLET_TYPE_LABELS[type] }))}
                    />
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Saldo awal (Rp)" htmlFor="onboarding-wallet-balance" hint="Contoh: 0, 500rb, 2jt">
                    <Input
                      id="onboarding-wallet-balance"
                      inputMode="decimal"
                      value={walletBalance}
                      onChange={(event) => setWalletBalance(formatMoneyInput(event.target.value))}
                      className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                    />
                  </Field>
                  <Field label="Institusi (opsional)" htmlFor="onboarding-wallet-institution">
                    <Input
                      id="onboarding-wallet-institution"
                      placeholder="Contoh: Bank Central Asia"
                      value={walletInstitution}
                      onChange={(event) => setWalletInstitution(event.target.value)}
                      className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                    />
                  </Field>
                </div>
                {error ? <InlineError message={error} /> : null}
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 rounded-xl border-line"
                    onClick={() => {
                      setError(null);
                      setStep(1);
                    }}
                  >
                    <ArrowLeft className="size-4" aria-hidden="true" />
                    Kembali
                  </Button>
                  <Button type="submit" className="h-11 rounded-xl px-5 text-sm font-semibold" disabled={saving}>
                    {saving ? (
                      <>
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                        Menyimpan...
                      </>
                    ) : (
                      "Simpan dan lanjut"
                    )}
                  </Button>
                </div>
              </form>
            </>
          ) : null}

          {step === 3 ? (
            <>
              <h1 className="text-xl font-bold tracking-tight">Transaksi (opsional)</h1>
              {activeWallets.length === 0 ? (
                <div className="space-y-4">
                  <p className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-3 text-sm text-warning">
                    Belum ada dompet. Tambahkan dompet dulu atau selesaikan onboarding tanpa transaksi.
                  </p>
                  {error ? <InlineError message={error} /> : null}
                  <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
                    <Button type="button" variant="outline" className="h-11 rounded-xl border-line" onClick={() => setStep(2)}>
                      <ArrowLeft className="size-4" aria-hidden="true" />
                      Tambah dompet
                    </Button>
                    <Button type="button" className="h-11 rounded-xl px-5" disabled={saving} onClick={() => void finishWithoutTransaction()}>
                      Selesaikan onboarding
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={(event) => void handleStep3(event)} className="space-y-4" noValidate>
                  <SegmentedControl
                    ariaLabel="Jenis transaksi pertama"
                    className="w-full sm:w-full"
                    value={txType}
                    onChange={(next) => {
                      setTxType(next);
                      const first = store.categories.find(
                        (category) => category.type === (next === "transfer" ? "expense" : next) && !category.is_archived,
                      );
                      setTxCategoryId(first?.id ?? "");
                    }}
                    options={[
                      { value: "expense", label: "Pengeluaran" },
                      { value: "income", label: "Pemasukan" },
                    ]}
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Nominal (Rp)" htmlFor="onboarding-tx-amount" hint="Contoh: 25rb, 1,5jt">
                      <Input
                        id="onboarding-tx-amount"
                        inputMode="decimal"
                        placeholder="25rb"
                        value={txAmount}
                        onChange={(event) => setTxAmount(formatMoneyInput(event.target.value))}
                        className="h-11 rounded-xl border-line bg-surface-2 px-3 text-base text-ink"
                      />
                    </Field>
                    <Field label="Dompet" htmlFor="onboarding-tx-wallet">
                      <ModernSelect
                        id="onboarding-tx-wallet"
                        className="h-11"
                        value={txWalletId || activeWallets[0]?.id || ""}
                        ariaLabel="Dompet"
                        onChange={setTxWalletId}
                        options={activeWallets.map((wallet) => ({
                          value: wallet.id,
                          label: `${wallet.name} (${formatRupiah(wallet.current_balance)})`,
                        }))}
                      />
                    </Field>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Kategori" htmlFor="onboarding-tx-category">
                      <ModernSelect
                        id="onboarding-tx-category"
                        className="h-11"
                        value={txCategoryId}
                        ariaLabel="Kategori"
                        onChange={setTxCategoryId}
                        options={[
                          { value: "", label: "Pilih kategori" },
                          ...categories.map((category) => ({ value: category.id, label: category.name })),
                        ]}
                      />
                    </Field>
                    <Field label="Deskripsi" htmlFor="onboarding-tx-description">
                      <Input
                        id="onboarding-tx-description"
                        placeholder={txType === "expense" ? "Contoh: Kopi pagi" : "Contoh: Gaji bulanan"}
                        value={txDescription}
                        onChange={(event) => setTxDescription(event.target.value)}
                        className="h-11 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                      />
                    </Field>
                  </div>
                  {error ? <InlineError message={error} /> : null}
                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 rounded-xl border-line"
                      onClick={() => {
                        setError(null);
                        setStep(2);
                      }}
                    >
                      <ArrowLeft className="size-4" aria-hidden="true" />
                      Kembali
                    </Button>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Button type="button" variant="ghost" className="h-11 rounded-xl" disabled={saving} onClick={() => void finishWithoutTransaction()}>
                        Lewati
                      </Button>
                      <Button type="submit" className="h-11 rounded-xl px-5 text-sm font-semibold" disabled={saving}>
                        {saving ? (
                          <>
                            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                            Menyimpan...
                          </>
                        ) : (
                          "Simpan dan selesaikan"
                        )}
                      </Button>
                    </div>
                  </div>
                </form>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
