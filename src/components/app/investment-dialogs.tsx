"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, SegmentedControl } from "@/components/controls";
import { StockPicker } from "@/components/stock-picker";
import { Money, useMoney } from "@/components/money";
import { useStore } from "@/lib/store";
import { D, roundMoney } from "@/lib/finance";
import { simulatePortfolioTransaction } from "@/lib/portfolio";
import { formatLots, formatNumber, parseAmount, todayISO } from "@/lib/format";
import type { Dividend, PortfolioTransaction } from "@/lib/types";
import type { DividendFormInput, PortfolioTransactionFormInput } from "@/lib/validation";
import { cn } from "@/lib/utils";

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
  const { store, savePortfolioTransaction } = useStore();
  const { format } = useMoney();
  const today = todayISO();

  const initialSymbol =
    editing?.symbol ?? presetSymbol ?? store.stocks.find((stock) => stock.symbol === "BBCA")?.symbol ?? store.stocks[0]?.symbol ?? "";
  const initialType = editing?.type ?? presetType ?? "buy";

  const [symbol, setSymbol] = useState(initialSymbol);
  const [type, setType] = useState<"buy" | "sell">(initialType);
  const [lotsText, setLotsText] = useState(editing ? String(editing.lots) : "");
  const [priceText, setPriceText] = useState(
    editing ? String(editing.price_per_share) : initialSymbol ? String(store.stocks.find((s) => s.symbol === initialSymbol)?.last_price ?? "") : "",
  );
  const [feeText, setFeeText] = useState(editing ? String(editing.fee) : "0");
  const [date, setDate] = useState(editing?.transaction_date ?? today);
  const [note, setNote] = useState(editing?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
    if (!editing) {
      const nextStock = store.stocks.find((item) => item.symbol === nextSymbol);
      if (nextStock) setPriceText(String(nextStock.last_price));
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
    const input: PortfolioTransactionFormInput = {
      symbol,
      type,
      lots: lotsParsed,
      price_per_share: priceParsed,
      fee: feeParsed,
      transaction_date: date,
      note,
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
      <DialogContent className="max-h-[92vh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-5 sm:max-w-lg">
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
          <Field label="Kode saham" htmlFor="ptx-symbol">
            <StockPicker
              id="ptx-symbol"
              stocks={store.stocks}
              value={symbol}
              onChange={handleSymbolChange}
              placeholder="Cari kode atau nama saham IDX"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Jumlah lots" htmlFor="ptx-lots" hint={`${formatLots(lotsParsed ?? 0)} = ${formatNumber((lotsParsed ?? 0) * 100)} lembar`}>
              <Input
                id="ptx-lots"
                value={lotsText}
                onChange={(event) => setLotsText(event.target.value.replace(/\D/g, ""))}
                placeholder="0"
                inputMode="numeric"
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <Field label="Harga per lembar" htmlFor="ptx-price" error={error}>
              <Input
                id="ptx-price"
                value={priceText}
                onChange={(event) => setPriceText(event.target.value)}
                placeholder="0"
                inputMode="decimal"
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Biaya transaksi (fee)" htmlFor="ptx-fee" hint="0 jika tidak ada">
              <Input
                id="ptx-fee"
                value={feeText}
                onChange={(event) => setFeeText(event.target.value)}
                placeholder="0"
                inputMode="decimal"
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <Field label="Tanggal transaksi" htmlFor="ptx-date">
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
          <Field label="Catatan (opsional)" htmlFor="ptx-note">
            <Input
              id="ptx-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Contoh: Beli bertahap bulanan"
              maxLength={120}
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>

          <section className="rounded-xl border border-line bg-surface-2/60 p-3.5" aria-label="Kalkulator P/L">
            <h3 className="mb-2 text-xs font-semibold text-ink">Kalkulator P/L</h3>
            {!simulation ? (
              <p className="text-xs text-muted-foreground">
                Isi jumlah lots dan harga per lembar untuk melihat estimasi.
              </p>
            ) : (
              <dl className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Lots tersedia saat ini</dt>
                  <dd className="tabular font-medium text-ink">{formatLots(simulation.available_lots)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Avg cost saat ini</dt>
                  <dd className="tabular font-medium text-ink">
                    <Money value={simulation.current_avg_cost} />
                  </dd>
                </div>
                {type === "buy" ? (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Estimasi total pembelian (termasuk fee)</dt>
                      <dd className="tabular font-medium text-ink">
                        <Money value={simulation.cost_estimate} />
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Avg cost setelah transaksi</dt>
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
                          <dt className="text-muted-foreground">Estimasi unrealized P/L</dt>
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
                      <dt className="text-muted-foreground">Estimasi hasil bersih (setelah fee)</dt>
                      <dd className="tabular font-medium text-ink">
                        <Money value={roundMoney(D(simulation.cost_estimate).minus(feeParsed ?? 0))} />
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Estimasi realized P/L</dt>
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
                      <dt className="text-muted-foreground">Lots tersisa setelah penjualan</dt>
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
            <Button type="submit" className="h-10 rounded-xl" disabled={saving || exceedsAvailable}>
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
  const { store, saveDividend } = useStore();
  const today = todayISO();
  const [symbol, setSymbol] = useState(
    editing?.symbol ?? presetSymbol ?? store.stocks.find((stock) => stock.symbol === "BBCA")?.symbol ?? store.stocks[0]?.symbol ?? "",
  );
  const [amountText, setAmountText] = useState(editing ? String(editing.amount) : "");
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
      <DialogContent className="w-[calc(100%-1.5rem)] rounded-2xl border border-line bg-surface p-5 sm:max-w-md">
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
          <Field label="Kode saham" htmlFor="div-symbol">
            <StockPicker
              id="div-symbol"
              stocks={store.stocks}
              value={symbol}
              onChange={setSymbol}
              placeholder="Cari kode atau nama saham IDX"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nominal bersih" htmlFor="div-amount" error={error}>
              <Input
                id="div-amount"
                value={amountText}
                onChange={(event) => setAmountText(event.target.value)}
                placeholder="Contoh: 250000"
                inputMode="decimal"
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <Field label="Tanggal pembayaran" htmlFor="div-date">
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
          <Field label="Catatan (opsional)" htmlFor="div-note">
            <Input
              id="div-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Contoh: Dividen interim 2026"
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
