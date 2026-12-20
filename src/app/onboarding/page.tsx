"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowUpRight, Check, Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Field, SegmentedControl } from "@/components/controls";
import { InlineError } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useStore } from "@/lib/store";
import { formatRupiah, parseAmount, todayISO } from "@/lib/format";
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
    updateProfile,
    loadDemoData,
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

  useEffect(() => {
    if (!authReady) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    if (ready && store.profile.onboarding_completed) {
      router.replace("/dashboard");
    }
  }, [authReady, ready, session, store.profile.onboarding_completed, router]);

  useEffect(() => {
    if (!ready) return;
    if (!name) {
      // Nama awal diisi sekali dari profil setelah data lokal selesai dimuat.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setName(store.profile.full_name === "Pengguna Baru" ? "" : store.profile.full_name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const activeWallets = store.wallets.filter((wallet) => !wallet.is_archived);
  const categories = store.categories.filter(
    (category) => category.type === (txType === "transfer" ? "expense" : txType) && !category.is_archived,
  );

  if (!authReady || !ready || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg p-6">
        <div className="w-full max-w-lg space-y-3">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  const handleStep1 = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const result = updateProfile({ full_name: name });
    if (!result.ok) {
      setError(result.error ?? "Nama tidak valid.");
      return;
    }
    setStep(2);
  };

  const handleUseDemo = () => {
    loadDemoData();
    toast.success("Data contoh dimuat. Selamat mencoba CatatDuit.");
    router.replace("/dashboard");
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
    const balance = walletBalance.trim() === "" ? 0 : parseAmount(walletBalance);
    if (balance === null) {
      setError("Saldo awal tidak valid. Contoh: 0, 500rb, 2jt.");
      return;
    }
    setSaving(true);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const input: WalletFormInput = {
      name: cleanName,
      type: walletType,
      institution: walletInstitution.trim() || undefined,
      initial_balance: balance,
      color: WALLET_DEFAULTS[walletType].color,
      icon: WALLET_DEFAULTS[walletType].icon,
    };
    const result = saveWallet(input);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Dompet gagal disimpan.");
      return;
    }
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
    await new Promise((resolve) => setTimeout(resolve, 100));
    const result = saveTransaction({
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
    completeOnboarding();
    toast.success("Onboarding selesai. Transaksi pertama tercatat.");
    router.replace("/dashboard");
  };

  const finishWithoutTransaction = () => {
    completeOnboarding();
    toast.success("Onboarding selesai.");
    router.replace("/dashboard");
  };

  return (
    <div className="flex min-h-screen flex-col items-center bg-bg px-4 py-8 text-ink sm:py-12">
      <div className="mb-6 flex items-center gap-2.5">
        <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Wallet className="size-5" aria-hidden="true" />
        </span>
        <span className="text-xl font-bold tracking-tight">CatatDuit</span>
      </div>

      <div className="w-full max-w-lg space-y-4">
        <ol className="grid grid-cols-3 gap-2" aria-label="Langkah onboarding">
          {STEPS.map((label, index) => {
            const number = index + 1;
            const active = step === number;
            const done = step > number;
            return (
              <li
                key={label}
                aria-current={active ? "step" : undefined}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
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

        <div className="card-panel space-y-5 p-6">
          {step === 1 ? (
            <>
              <div className="space-y-1">
                <p className="section-label">Langkah 1 dari 3</p>
                <h1 className="text-xl font-bold tracking-tight">Profil keuangan dasar</h1>
                <p className="text-sm text-muted-foreground">
                  Mata uang Rupiah (IDR) dan zona waktu Asia/Jakarta. Anda bisa mengubah nama nanti di Pengaturan.
                </p>
              </div>
              <form onSubmit={handleStep1} className="space-y-4" noValidate>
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
                <Button type="submit" className="h-11 w-full rounded-xl text-sm font-semibold">
                  Lanjut ke dompet pertama
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Button>
              </form>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-line" />
                atau
                <span className="h-px flex-1 bg-line" />
              </div>
              <div className="space-y-2">
                <Button type="button" variant="outline" className="h-11 w-full rounded-xl border-line bg-surface-2" onClick={handleUseDemo}>
                  Gunakan data contoh (Raka)
                </Button>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Memuat dompet, transaksi, aset, target, dan portofolio fiktif. Data contoh berlabel dan bisa dihapus satu aksi.
                </p>
              </div>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <div className="space-y-1">
                <p className="section-label">Langkah 2 dari 3</p>
                <h1 className="text-xl font-bold tracking-tight">Dompet pertama</h1>
                <p className="text-sm text-muted-foreground">
                  Tambahkan rekening bank, dompet digital, atau uang tunai yang paling sering Anda pakai.
                </p>
              </div>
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
                    <select
                      id="onboarding-wallet-type"
                      className="field-base h-11"
                      value={walletType}
                      onChange={(event) => setWalletType(event.target.value as WalletType)}
                    >
                      {WALLET_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {WALLET_TYPE_LABELS[type]}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Saldo awal (Rp)" htmlFor="onboarding-wallet-balance" hint="Contoh: 0, 500rb, 2jt">
                    <Input
                      id="onboarding-wallet-balance"
                      inputMode="decimal"
                      value={walletBalance}
                      onChange={(event) => setWalletBalance(event.target.value)}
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
              <div className="space-y-1">
                <p className="section-label">Langkah 3 dari 3</p>
                <h1 className="text-xl font-bold tracking-tight">Transaksi pertama (opsional)</h1>
                <p className="text-sm text-muted-foreground">
                  Catat satu transaksi agar dashboard langsung terisi. Anda bisa melewati langkah ini.
                </p>
              </div>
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
                    <Button type="button" className="h-11 rounded-xl px-5" onClick={finishWithoutTransaction}>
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
                        onChange={(event) => setTxAmount(event.target.value)}
                        className="h-11 rounded-xl border-line bg-surface-2 px-3 text-base text-ink"
                      />
                    </Field>
                    <Field label="Dompet" htmlFor="onboarding-tx-wallet">
                      <select
                        id="onboarding-tx-wallet"
                        className="field-base h-11"
                        value={txWalletId || activeWallets[0]?.id || ""}
                        onChange={(event) => setTxWalletId(event.target.value)}
                      >
                        {activeWallets.map((wallet) => (
                          <option key={wallet.id} value={wallet.id}>
                            {wallet.name} ({formatRupiah(wallet.current_balance)})
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Kategori" htmlFor="onboarding-tx-category">
                      <select
                        id="onboarding-tx-category"
                        className="field-base h-11"
                        value={txCategoryId}
                        onChange={(event) => setTxCategoryId(event.target.value)}
                      >
                        <option value="">Pilih kategori</option>
                        {categories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>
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
                      <Button type="button" variant="ghost" className="h-11 rounded-xl" onClick={finishWithoutTransaction}>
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
