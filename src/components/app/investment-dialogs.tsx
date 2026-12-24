"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, SegmentedControl } from "@/components/controls";
import { ModernSelect } from "@/components/modern-select";
import { StockPicker } from "@/components/stock-picker";
import { Money, useMoney } from "@/components/money";
import { useStore } from "@/lib/store";
import { D, roundMoney } from "@/lib/finance";
import { simulatePortfolioTransaction } from "@/lib/portfolio";
import { formatLots, formatMoneyInput, formatNumber, parseAmount, todayISO } from "@/lib/format";
import type { Dividend, PortfolioTransaction } from "@/lib/types";
import type { DividendFormInput, PortfolioTransactionFormInput } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

function parseMoneyInput(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (/^0+([.,]0+)?$/.test(trimmed)) return 0;
  return parseAmount(trimmed);
}

export function PortfolioTransactionDialog({
  editing,
  presetSymbol,
  presetType,
  onClose,
}: {
  editing: PortfolioTransaction | null;
  presetSymbol?: string;
  presetType?: "buy" | "sell";
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { store, savePortfolioTransaction, applyQuotes } = useStore();
  const { format } = useMoney();
  const today = todayISO();

  const initialSymbol =
    editing?.symbol ?? presetSymbol ?? store.stocks.find((stock) => stock.symbol === "BBCA")?.symbol ?? store.stocks[0]?.symbol ?? "";
  const initialType = editing?.type ?? presetType ?? "buy";

  const [symbol, setSymbol] = useState(initialSymbol);
  const [type, setType] = useState<"buy" | "sell">(initialType);
  const [lotsText, setLotsText] = useState(editing ? String(editing.lots) : "");
  const [priceText, setPriceText] = useState(
    editing ? formatMoneyInput(String(editing.price_per_share)) : initialSymbol ? formatMoneyInput(String(store.stocks.find((s) => s.symbol === initialSymbol)?.last_price ?? "")) : "",
  );
  const [feeText, setFeeText] = useState(editing ? formatMoneyInput(String(editing.fee)) : "0");
  const [date, setDate] = useState(editing?.transaction_date ?? today);
  const [note, setNote] = useState(editing?.note ?? "");
  const [walletId, setWalletId] = useState(
    editing?.wallet_id ?? store.wallets.find((wallet) => wallet.is_default && !wallet.is_archived)?.id ?? "",
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [priceLoading, setPriceLoading] = useState(false);
  const priceRequestRef = useRef(0);
  const priceTouchedRef = useRef(false);

  const loadLivePrice = useCallback(
    async (targetSymbol: string) => {
      if (!targetSymbol) return;
      const requestId = ++priceRequestRef.current;
      setPriceLoading(true);
      try {
        const response = await fetch(
          `/api/market/quotes?symbols=${encodeURIComponent(targetSymbol)}&gold=0&fresh=1`,
          { cache: "no-store" },
        );
        if (!response.ok) return;
        const payload = (await response.json()) as {
          quotes?: Array<{
            symbol: string;
            price: number;
            previous_close?: number;
            fetched_at?: string;
            source?: "mock" | "provider";
          }>;
        };
        const quote = payload.quotes?.find((item) => item.symbol === targetSymbol);
        if (!quote || requestId !== priceRequestRef.current) return;
        if (typeof quote.price === "number" && quote.price > 0) {
          applyQuotes([
            {
              symbol: quote.symbol,
              price: quote.price,
              previous_close: quote.previous_close ?? quote.price,
              fetched_at: quote.fetched_at ?? new Date().toISOString(),
              source: quote.source === "mock" ? "mock" : "provider",
            },
          ]);
          if (!priceTouchedRef.current) {
            setPriceText(formatMoneyInput(String(Math.round(quote.price))));
          }
        }
      } catch {
        // Gunakan harga tersimpan bila permintaan harga terbaru gagal.
      } finally {
        if (requestId === priceRequestRef.current) setPriceLoading(false);
      }
    },
    [applyQuotes],
  );

  useEffect(() => {
    if (editing || !initialSymbol) return;
    const timer = window.setTimeout(() => {
      void loadLivePrice(initialSymbol);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [editing, initialSymbol, loadLivePrice]);

  const stock = store.stocks.find((item) => item.symbol === symbol);
  const lotsParsed = /^\d+$/.test(lotsText.trim()) ? Number(lotsText.trim()) : null;
  const priceParsed = parseMoneyInput(priceText);
  const feeParsed = feeText.trim() === "" ? 0 : parseMoneyInput(feeText);

  const simulation =
    symbol && lotsParsed !== null && lotsParsed > 0 && priceParsed !== null && priceParsed > 0 && feeParsed !== null
      ? simulatePortfolioTransaction(store, {
          symbol,
          type,
          lots: lotsParsed,
          price_per_share: priceParsed,
          fee: feeParsed,
        })
      : null;

  const exceedsAvailable =
    type === "sell" && simulation !== null && lotsParsed !== null && lotsParsed > simulation.available_lots;

  const selectableWallets = store.wallets.filter(
    (wallet) => !wallet.is_archived || (editing && editing.wallet_id === wallet.id),
  );
  const selectedWallet = selectableWallets.find((wallet) => wallet.id === walletId);
  let walletAvailable: number | null = null;
  if (selectedWallet) {
    let available = D(selectedWallet.current_balance);
    if (editing && editing.wallet_id === selectedWallet.id) {
      const oldGross = D(editing.lots).mul(100).mul(D(editing.price_per_share));
      available =
        editing.type === "buy"
          ? available.plus(oldGross.plus(D(editing.fee)))
          : available.minus(oldGross.minus(D(editing.fee)));
    }
    walletAvailable = roundMoney(available);
  }
  const walletAfter =
    simulation && walletAvailable !== null
      ? roundMoney(
          type === "buy"
            ? D(walletAvailable).minus(D(simulation.cost_estimate))
            : D(walletAvailable).plus(D(simulation.cost_estimate).minus(D(feeParsed ?? 0))),
        )
      : null;
  const walletInsufficient =
    type === "buy" &&
    Boolean(walletId) &&
    walletAvailable !== null &&
    simulation !== null &&
    walletAvailable < simulation.cost_estimate;

  let buyMarketAfter: number | null = null;
  let buyUnrealizedAfter: number | null = null;
  if (type === "buy" && simulation && stock && stock.last_price > 0) {
    const totalLotsAfter = simulation.current_lots + (lotsParsed ?? 0);
    const totalCostAfter = roundMoney(
      D(simulation.current_lots).mul(100).mul(simulation.current_avg_cost).plus(simulation.cost_estimate),
    );
    buyMarketAfter = roundMoney(D(totalLotsAfter).mul(100).mul(stock.last_price));
    buyUnrealizedAfter = roundMoney(D(buyMarketAfter).minus(totalCostAfter));
  }

  const handleSymbolChange = (nextSymbol: string) => {
    setSymbol(nextSymbol);
    priceTouchedRef.current = false;
    if (!editing) {
      const nextStock = store.stocks.find((item) => item.symbol === nextSymbol);
      if (nextStock) setPriceText(formatMoneyInput(String(nextStock.last_price)));
      void loadLivePrice(nextSymbol);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    if (!symbol) {
      setError("Pilih kode saham.");
      return;
    }
    if (lotsParsed === null || lotsParsed <= 0) {
      setError("Lots harus bilangan bulat lebih dari 0.");
      return;
    }
    if (priceParsed === null || priceParsed <= 0) {
      setError("Harga per lembar harus lebih dari 0.");
      return;
    }
    if (feeParsed === null) {
      setError("Biaya transaksi tidak boleh negatif.");
      return;
    }
    if (exceedsAvailable) {
      setError(`Jual ${symbol} melebihi lots tersedia. Lots tersedia: ${simulation?.available_lots ?? 0}`);
      return;
    }
    if (walletInsufficient && selectedWallet && walletAvailable !== null) {
      setError(`Saldo ${selectedWallet.name} tidak cukup. Tersedia ${format(walletAvailable)}.`);
      return;
    }
    const input: PortfolioTransactionFormInput = {
      symbol,
      type,
      lots: lotsParsed,
      price_per_share: priceParsed,
      fee: feeParsed,
      transaction_date: date,
      note,
      wallet_id: walletId || null,
    };
    setSaving(true);
    const result = await savePortfolioTransaction(input, editing?.id);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Transaksi portofolio gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Transaksi portofolio disimpan.");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:max-w-lg sm:p-5">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">
            {editing ? "Ubah transaksi saham" : "Tambah transaksi Saham"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            1 lot = 100 lembar. Avg cost memakai moving average dan biaya beli menambah biaya perolehan.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <SegmentedControl
            ariaLabel="Jenis transaksi saham"
            value={type}
            onChange={(next) => setType(next)}
            options={[
              { value: "buy", label: "Beli" },
              { value: "sell", label: "Jual" },
            ]}
          />
          <Field label={t("Kode saham")} htmlFor="ptx-symbol">
            <StockPicker
              id="ptx-symbol"
              stocks={store.stocks}
              value={symbol}
              onChange={handleSymbolChange}
              placeholder={t("Cari kode atau nama saham IDX")}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("Jumlah lots")} htmlFor="ptx-lots" hint={`${formatLots(lotsParsed ?? 0)} = ${formatNumber((lotsParsed ?? 0) * 100)} lembar`}>
              <Input
                id="ptx-lots"
                value={lotsText}
                onChange={(event) => setLotsText(event.target.value.replace(/\D/g, ""))}
                placeholder="0"
                inputMode="numeric"
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <Field
              label={t("Harga per lembar")}
              htmlFor="ptx-price"
              error={error}
              hint={priceLoading ? "Mengambil harga terbaru..." : "Terisi otomatis mengikuti harga pasar saat ini."}
            >
              <Input
                id="ptx-price"
                value={priceText}
                onChange={(event) => {
                  priceTouchedRef.current = true;
                  setPriceText(formatMoneyInput(event.target.value));
                }}
                placeholder="0"
                inputMode="decimal"
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("Biaya transaksi (fee)")} htmlFor="ptx-fee" hint={t("0 jika tidak ada")}>
              <Input
                id="ptx-fee"
                value={feeText}
                onChange={(event) => setFeeText(formatMoneyInput(event.target.value))}
                placeholder="0"
                inputMode="decimal"
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <Field label={t("Tanggal transaksi")} htmlFor="ptx-date">
              <input
                id="ptx-date"
                type="date"
                className="field-base h-10"
                value={date}
                max={today}
                onChange={(event) => setDate(event.target.value)}
              />
            </Field>
          </div>
          <Field
            label={type === "buy" ? t("Bayar dari dompet") : t("Terima ke dompet")}
            htmlFor="ptx-wallet"
            error={
              walletInsufficient && selectedWallet && walletAvailable !== null
                ? `Saldo ${selectedWallet.name} tidak cukup. Tersedia ${format(walletAvailable)}.`
                : undefined
            }
            hint={
              selectedWallet
                ? walletAfter !== null
                  ? `${t("Saldo saat ini")}: ${format(selectedWallet.current_balance)} · ${t("Saldo setelah transaksi")}: ${format(walletAfter)}`
                  : `${t("Saldo saat ini")}: ${format(selectedWallet.current_balance)}`
                : t("Pilih dompet agar pembelian saham mengurangi saldo dompet.")
            }
          >
            <ModernSelect
              id="ptx-wallet"
              className="h-10"
              value={walletId}
              ariaLabel={type === "buy" ? t("Bayar dari dompet") : t("Terima ke dompet")}
              onChange={setWalletId}
              options={[
                { value: "", label: t("Tanpa dompet (tidak mengubah saldo)") },
                ...selectableWallets.map((wallet) => ({
                  value: wallet.id,
                  label: `${wallet.name}${wallet.is_archived ? " (arsip)" : ""}`,
                })),
              ]}
            />
          </Field>
          <Field label={t("Catatan (opsional)")} htmlFor="ptx-note">
            <Input
              id="ptx-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t("Contoh: Beli bertahap bulanan")}
              maxLength={120}
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>

          <section className="rounded-xl border border-line bg-surface-2/60 p-3.5" aria-label={t("Kalkulator P/L")}>
            <h3 className="mb-2 text-xs font-semibold text-ink">{t("Kalkulator P/L")}</h3>
            {!simulation ? (
              <p className="text-xs text-muted-foreground">
                Isi jumlah lots dan harga per lembar untuk melihat estimasi.
              </p>
            ) : (
              <dl className="space-y-1.5 text-xs [&_dd]:shrink-0 [&_dt]:min-w-0">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">{t("Lots tersedia saat ini")}</dt>
                  <dd className="tabular font-medium text-ink">{formatLots(simulation.available_lots)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">{t("Avg cost saat ini")}</dt>
                  <dd className="tabular font-medium text-ink">
                    <Money value={simulation.current_avg_cost} />
                  </dd>
                </div>
                {type === "buy" ? (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">{t("Estimasi total pembelian (termasuk fee)")}</dt>
                      <dd className="tabular font-medium text-ink">
                        <Money value={simulation.cost_estimate} />
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">{t("Avg cost setelah transaksi")}</dt>
                      <dd className="tabular font-medium text-ink">
                        <Money value={simulation.avg_cost_after ?? 0} />
                      </dd>
                    </div>
                    {buyMarketAfter !== null && buyUnrealizedAfter !== null ? (
                      <>
                        <div className="flex items-center justify-between gap-3">
                          <dt className="text-muted-foreground">
                            Estimasi nilai pasar setelah transaksi (harga {format(stock?.last_price ?? 0)})
                          </dt>
                          <dd className="tabular font-medium text-ink">
                            <Money value={buyMarketAfter} />
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <dt className="text-muted-foreground">{t("Estimasi unrealized P/L")}</dt>
                          <dd
                            className={cn(
                              "tabular font-semibold",
                              buyUnrealizedAfter >= 0 ? "text-primary" : "text-danger",
                            )}
                          >
                            <Money value={buyUnrealizedAfter} signed />
                          </dd>
                        </div>
                      </>
                    ) : null}
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">{t("Estimasi hasil bersih (setelah fee)")}</dt>
                      <dd className="tabular font-medium text-ink">
                        <Money value={roundMoney(D(simulation.cost_estimate).minus(feeParsed ?? 0))} />
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">{t("Estimasi realized P/L")}</dt>
                      <dd
                        className={cn(
                          "tabular font-semibold",
                          (simulation.realized_pl_estimate ?? 0) >= 0 ? "text-primary" : "text-danger",
                        )}
                      >
                        <Money value={simulation.realized_pl_estimate ?? 0} signed />
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">{t("Lots tersisa setelah penjualan")}</dt>
                      <dd
                        className={cn(
                          "tabular font-medium",
                          exceedsAvailable ? "text-danger" : "text-ink",
                        )}
                      >
                        {formatLots(Math.max(simulation.available_lots - (lotsParsed ?? 0), 0))}
                      </dd>
                    </div>
                  </>
                )}
              </dl>
            )}
            {exceedsAvailable ? (
              <p role="alert" className="mt-2 text-xs text-danger">
                Jual {symbol} melebihi lots tersedia. Lots tersedia: {simulation?.available_lots ?? 0}
              </p>
            ) : null}
            {type === "sell" ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Avg cost tidak berubah saat menjual. Jika seluruh lots terjual, avg cost direset ke 0.
              </p>
            ) : null}
          </section>

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="h-10 rounded-xl border-line" disabled={saving} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" className="h-10 rounded-xl" disabled={saving || exceedsAvailable || walletInsufficient}>
              {saving
                ? "Menyimpan..."
                : editing
                  ? "Simpan perubahan"
                  : type === "buy"
                    ? "Simpan pembelian"
                    : "Simpan penjualan"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DividendDialog({
  editing,
  presetSymbol,
  onClose,
}: {
  editing: Dividend | null;
  presetSymbol?: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { store, saveDividend } = useStore();
  const today = todayISO();
  const [symbol, setSymbol] = useState(
    editing?.symbol ?? presetSymbol ?? store.stocks.find((stock) => stock.symbol === "BBCA")?.symbol ?? store.stocks[0]?.symbol ?? "",
  );
  const [amountText, setAmountText] = useState(editing ? formatMoneyInput(String(editing.amount)) : "");
  const [date, setDate] = useState(editing?.payment_date ?? today);
  const [note, setNote] = useState(editing?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const amountParsed = parseMoneyInput(amountText);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    if (!symbol) {
      setError("Pilih kode saham.");
      return;
    }
    if (amountParsed === null || amountParsed <= 0) {
      setError("Nominal dividen harus lebih dari 0. Contoh: 250000 atau 250rb.");
      return;
    }
    const input: DividendFormInput = {
      symbol,
      amount: amountParsed,
      payment_date: date,
      note,
    };
    setSaving(true);
    const result = await saveDividend(input, editing?.id);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Dividen gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Dividen disimpan.");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] rounded-2xl border border-line bg-surface p-4 sm:p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">
            {editing ? "Ubah Dividen" : "Catat Dividen"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Dividen menambah total dividen dan total return portofolio, tetapi tidak mengubah saldo dompet secara
            otomatis.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Field label={t("Kode saham")} htmlFor="div-symbol">
            <StockPicker
              id="div-symbol"
              stocks={store.stocks}
              value={symbol}
              onChange={setSymbol}
              placeholder={t("Cari kode atau nama saham IDX")}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("Nominal bersih")} htmlFor="div-amount" error={error}>
              <Input
                id="div-amount"
                value={amountText}
                onChange={(event) => setAmountText(formatMoneyInput(event.target.value))}
                placeholder={t("Contoh: 250000")}
                inputMode="decimal"
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <Field label={t("Tanggal pembayaran")} htmlFor="div-date">
              <input
                id="div-date"
                type="date"
                className="field-base h-10"
                value={date}
                max={today}
                onChange={(event) => setDate(event.target.value)}
              />
            </Field>
          </div>
          <Field label={t("Catatan (opsional)")} htmlFor="div-note">
            <Input
              id="div-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t("Contoh: Dividen interim 2026")}
              maxLength={120}
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="h-10 rounded-xl border-line" disabled={saving} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" className="h-10 rounded-xl" disabled={saving}>
              {saving ? "Menyimpan..." : editing ? "Simpan perubahan" : "Catat dividen"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
