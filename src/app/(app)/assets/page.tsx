"use client";

import { useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, Field, IconBadge, PageHeader, ProgressLine, StatusBadge } from "@/components/controls";
import { KpiCard } from "@/components/kpi-card";
import { Money, useMoney } from "@/components/money";
import { ChartCard, DonutChart, type DonutDatum } from "@/components/charts";
import { ASSET_CATEGORY_ICONS, DynamicIcon } from "@/components/icons";
import { EmptyState, PageSkeleton } from "@/components/states";
import { useStore } from "@/lib/store";
import { D, getNetWorthBreakdown, getNonCashAssetsTotal, getWalletTotal, roundMoney, roundPct } from "@/lib/finance";
import { calculatePortfolio } from "@/lib/portfolio";
import { formatDateID, formatPercent, parseAmount, todayISO } from "@/lib/format";
import { ASSET_CATEGORIES, ASSET_CATEGORY_LABELS, type AssetFormInput } from "@/lib/validation";
import { cn } from "@/lib/utils";
import type { Asset, AssetCategory } from "@/lib/types";

const CATEGORY_COLORS: Record<AssetCategory, string> = {
  gold: "#F59E0B",
  mutual_fund: "#8B5CF6",
  bond: "#06B6D4",
  property: "#10B981",
  vehicle: "#FB923C",
  other: "#94A3B8",
};

const DERIVED_COLORS = {
  cash: "#3B82F6",
  stock: "#84CC16",
};

type LiquidityBucket = "liquid" | "semi" | "illiquid";

const LIQUIDITY_BUCKET: Record<AssetCategory, LiquidityBucket> = {
  gold: "semi",
  mutual_fund: "semi",
  bond: "semi",
  property: "illiquid",
  vehicle: "illiquid",
  other: "semi",
};

const LIQUIDITY_LABELS: Record<LiquidityBucket, string> = {
  liquid: "Likuid",
  semi: "Semi-likuid",
  illiquid: "Tidak likuid",
};

const LIQUIDITY_HINTS: Record<LiquidityBucket, string> = {
  liquid: "Kas & tabungan dan saham yang bisa dicairkan cepat.",
  semi: "Emas, reksa dana, obligasi, dan aset lain yang butuh beberapa hari kerja.",
  illiquid: "Properti dan kendaraan yang butuh waktu lama untuk dijual.",
};

function parseMoneyInput(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (/^0+([.,]0+)?$/.test(trimmed)) return 0;
  return parseAmount(trimmed);
}

type SortKey = "value_desc" | "change_desc" | "date_desc" | "name_asc";

function AssetDialog({ editing, onClose }: { editing: Asset | null; onClose: () => void }) {
  const { saveAsset } = useStore();
  const today = todayISO();
  const [name, setName] = useState(editing?.name ?? "");
  const [category, setCategory] = useState<AssetCategory>(editing?.category ?? "gold");
  const [purchaseDate, setPurchaseDate] = useState(editing?.purchase_date ?? today);
  const [purchaseText, setPurchaseText] = useState(editing ? String(editing.purchase_price) : "");
  const [quantityText, setQuantityText] = useState(editing ? String(editing.quantity) : "1");
  const [unit, setUnit] = useState(editing?.unit ?? "unit");
  const [autoValuation, setAutoValuation] = useState(editing?.auto_valuation === true);
  const [currentText, setCurrentText] = useState(
    editing && editing.current_value !== null ? String(editing.current_value) : "",
  );
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [error, setError] = useState<string | null>(null);

  const purchaseParsed = parseMoneyInput(purchaseText);
  const currentParsed = currentText.trim() === "" ? null : parseMoneyInput(currentText);
  const quantityParsed = Number(quantityText.replace(",", "."));

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Nama aset wajib diisi.");
      return;
    }
    if (purchaseParsed === null) {
      setError("Harga perolehan tidak valid. Contoh: 5000000 atau 5jt.");
      return;
    }
    if (!Number.isFinite(quantityParsed) || quantityParsed <= 0) {
      setError("Jumlah aset harus angka lebih dari 0.");
      return;
    }
    const isAutoGold = autoValuation && category === "gold";
    const effectiveUnit = isAutoGold ? "gram" : unit.trim();
    if (!effectiveUnit) {
      setError("Satuan wajib diisi, misalnya gram, unit, m², atau lembar.");
      return;
    }
    if (!isAutoGold && currentText.trim() !== "" && currentParsed === null) {
      setError("Nilai saat ini tidak valid. Kosongkan jika belum divaluasi.");
      return;
    }
    const input: AssetFormInput = {
      name,
      category,
      purchase_date: purchaseDate,
      purchase_price: purchaseParsed,
      quantity: quantityParsed,
      unit: effectiveUnit,
      current_value: isAutoGold ? null : currentParsed,
      auto_valuation: isAutoGold,
      notes,
    };
    const result = saveAsset(input, editing?.id);
    if (!result.ok) {
      setError(result.error ?? "Aset gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Aset disimpan.");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">
            {editing ? "Edit Aset" : "Tambah Aset Non-Kas"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Catat aset selain kas dan saham. Kas dompet dan portofolio saham ditampilkan otomatis sebagai kategori
            turunan agar tidak tercatat ganda.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Field label="Nama aset" htmlFor="asset-name" error={error}>
            <Input
              id="asset-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Contoh: Emas Antam 10 gram"
              maxLength={80}
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Kategori" htmlFor="asset-category">
              <select
                id="asset-category"
                className="field-base h-10"
                value={category}
                onChange={(event) => setCategory(event.target.value as AssetCategory)}
              >
                {ASSET_CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {ASSET_CATEGORY_LABELS[item]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Tanggal pembelian" htmlFor="asset-date">
              <input
                id="asset-date"
                type="date"
                className="field-base h-10"
                value={purchaseDate}
                max={today}
                onChange={(event) => setPurchaseDate(event.target.value)}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Harga perolehan total"
              htmlFor="asset-purchase"
              hint={
                purchaseParsed !== null
                  ? `Terbaca: Rp${Math.round(purchaseParsed).toLocaleString("id-ID")}`
                  : "Total yang dibayar, contoh: 5000000 atau 5jt"
              }
            >
              <Input
                id="asset-purchase"
                value={purchaseText}
                onChange={(event) => setPurchaseText(event.target.value)}
                placeholder="0"
                inputMode="decimal"
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <Field
              label="Nilai saat ini total (opsional)"
              htmlFor="asset-current"
              hint={autoValuation && category === "gold" ? "Otomatis dari harga emas × gram." : "Kosongkan jika belum divaluasi."}
            >
              <Input
                id="asset-current"
                value={autoValuation && category === "gold" ? "" : currentText}
                onChange={(event) => setCurrentText(event.target.value)}
                placeholder={autoValuation && category === "gold" ? "Otomatis" : "Belum divaluasi"}
                inputMode="decimal"
                disabled={autoValuation && category === "gold"}
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
          </div>
          {category === "gold" ? (
            <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-surface-2/50 p-4">
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink">Valuasi otomatis (mengikuti harga emas)</p>
                <p className="text-xs text-muted-foreground">
                  Nilai saat ini dihitung otomatis: harga emas per gram × jumlah gram. Diperbarui setiap kali harga
                  emas tersinkron.
                </p>
              </div>
              <Switch
                checked={autoValuation}
                onCheckedChange={setAutoValuation}
                aria-label="Valuasi otomatis mengikuti harga emas"
              />
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Jumlah / kuantitas" htmlFor="asset-quantity">
              <Input
                id="asset-quantity"
                value={quantityText}
                onChange={(event) => setQuantityText(event.target.value)}
                placeholder="1"
                inputMode="decimal"
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <Field label="Satuan" htmlFor="asset-unit" hint={autoValuation && category === "gold" ? "Dikunci ke gram." : "Contoh: gram, unit, m², lembar."}>
              <Input
                id="asset-unit"
                value={autoValuation && category === "gold" ? "gram" : unit}
                onChange={(event) => setUnit(event.target.value)}
                placeholder="unit"
                maxLength={20}
                disabled={autoValuation && category === "gold"}
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
          </div>
          <Field label="Catatan (opsional)" htmlFor="asset-notes">
            <Textarea
              id="asset-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Lokasi penyimpanan, nomor sertifikat, atau keterangan lain"
              maxLength={240}
              rows={2}
              className="min-h-16 rounded-xl border-line bg-surface-2 px-3 py-2 text-sm text-ink"
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="h-10 rounded-xl border-line" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" className="h-10 rounded-xl">
              {editing ? "Simpan perubahan" : "Tambah aset"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ValuationDialog({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const { store, addValuation } = useStore();
  const { format } = useMoney();
  const today = todayISO();
  const [valueText, setValueText] = useState(asset.current_value !== null ? String(asset.current_value) : "");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const valuations = store.asset_valuations
    .filter((item) => item.asset_id === asset.id)
    .sort((a, b) => b.valued_at.localeCompare(a.valued_at));

  const parsed = parseMoneyInput(valueText);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (parsed === null) {
      setError("Nilai valuasi tidak valid. Contoh: 5500000 atau 5,5jt.");
      return;
    }
    const result = addValuation(asset.id, parsed, date, note);
    if (!result.ok) {
      setError(result.error ?? "Valuasi gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Valuasi aset ditambahkan.");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">Perbarui Nilai Aset</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {asset.name} · Nilai saat ini {asset.current_value !== null ? format(asset.current_value) : "belum divaluasi"}.
            Setiap pembaruan menambah riwayat valuasi dan memperbarui snapshot kekayaan.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Nilai saat ini total"
              htmlFor="valuation-value"
              error={error}
              hint={parsed !== null ? `Terbaca: ${format(parsed)}` : "Contoh: 5500000 atau 5,5jt"}
            >
              <Input
                id="valuation-value"
                value={valueText}
                onChange={(event) => setValueText(event.target.value)}
                placeholder="0"
                inputMode="decimal"
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <Field label="Tanggal valuasi" htmlFor="valuation-date">
              <input
                id="valuation-date"
                type="date"
                className="field-base h-10"
                value={date}
                max={today}
                onChange={(event) => setDate(event.target.value)}
              />
            </Field>
          </div>
          <Field label="Catatan (opsional)" htmlFor="valuation-note">
            <Input
              id="valuation-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Contoh: Harga emas naik"
              maxLength={120}
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="h-10 rounded-xl border-line" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" className="h-10 rounded-xl">
              Simpan valuasi
            </Button>
          </div>
        </form>
        <div className="space-y-2 border-t border-line pt-4">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink">
            <History className="size-3.5" aria-hidden="true" />
            Riwayat valuasi ({valuations.length})
          </h3>
          {valuations.length === 0 ? (
            <p className="text-xs text-muted-foreground">Belum ada riwayat valuasi untuk aset ini.</p>
          ) : (
            <ul className="max-h-48 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {valuations.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2">
                  <span className="min-w-0">
                    <span className="block text-muted-foreground">{formatDateID(item.valued_at)}</span>
                    <span className="block truncate text-muted-foreground">{item.note}</span>
                  </span>
                  <Money value={item.value} className="font-medium text-ink" />
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function AssetsPage() {
  const { store, ready, deleteAsset } = useStore();
  const { format } = useMoney();

  const [dialog, setDialog] = useState<{ open: boolean; editing: Asset | null }>({ open: false, editing: null });
  const [valuationTarget, setValuationTarget] = useState<Asset | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Asset | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | AssetCategory>("all");
  const [sort, setSort] = useState<SortKey>("value_desc");

  const summary = useMemo(() => {
    const netWorth = getNetWorthBreakdown(store);
    const walletsTotal = getWalletTotal(store);
    const portfolio = calculatePortfolio(store);
    const nonCash = getNonCashAssetsTotal(store);
    const unvalued = store.assets.filter((asset) => asset.current_value === null);

    const categoryTotals = new Map<AssetCategory, ReturnType<typeof D>>();
    for (const asset of store.assets) {
      if (asset.current_value === null) continue;
      categoryTotals.set(asset.category, (categoryTotals.get(asset.category) ?? D(0)).plus(D(asset.current_value)));
    }

    const liquidity: Record<LiquidityBucket, ReturnType<typeof D>> = {
      liquid: D(walletsTotal).plus(portfolio.market_value),
      semi: D(0),
      illiquid: D(0),
    };
    for (const asset of store.assets) {
      if (asset.current_value === null) continue;
      liquidity[LIQUIDITY_BUCKET[asset.category]] = liquidity[LIQUIDITY_BUCKET[asset.category]].plus(
        D(asset.current_value),
      );
    }

    const presentCategories = new Set<string>();
    if (walletsTotal > 0) presentCategories.add("cash");
    if (portfolio.market_value > 0) presentCategories.add("stock");
    for (const [category, total] of categoryTotals.entries()) {
      if (total.gt(0)) presentCategories.add(category);
    }

    return {
      netWorth,
      walletsTotal,
      portfolio,
      nonCash,
      unvalued,
      categoryTotals,
      liquidity,
      presentCategories,
      totalLiquidity: liquidity.liquid.plus(liquidity.semi).plus(liquidity.illiquid),
    };
  }, [store]);

  const filteredAssets = useMemo(() => {
    const query = search.trim().toLowerCase();
    const rows = store.assets
      .filter((asset) => categoryFilter === "all" || asset.category === categoryFilter)
      .filter(
        (asset) =>
          !query ||
          asset.name.toLowerCase().includes(query) ||
          asset.notes.toLowerCase().includes(query) ||
          ASSET_CATEGORY_LABELS[asset.category].toLowerCase().includes(query),
      );
    const changeOf = (asset: Asset) =>
      asset.current_value !== null ? asset.current_value - asset.purchase_price : Number.NEGATIVE_INFINITY;
    return [...rows].sort((a, b) => {
      if (sort === "value_desc") {
        return (b.current_value ?? -1) - (a.current_value ?? -1);
      }
      if (sort === "change_desc") return changeOf(b) - changeOf(a);
      if (sort === "date_desc") return b.purchase_date.localeCompare(a.purchase_date);
      return a.name.localeCompare(b.name, "id");
    });
  }, [store.assets, search, categoryFilter, sort]);

  if (!ready) return <PageSkeleton />;

  const totalAssets = summary.netWorth.total;
  const donutData: DonutDatum[] = [];
  if (summary.walletsTotal > 0) {
    donutData.push({ name: "Kas & Tabungan", value: summary.walletsTotal, color: DERIVED_COLORS.cash });
  }
  if (summary.portfolio.market_value > 0) {
    donutData.push({ name: "Saham", value: summary.portfolio.market_value, color: DERIVED_COLORS.stock });
  }
  for (const category of ASSET_CATEGORIES) {
    const total = summary.categoryTotals.get(category)?.toNumber() ?? 0;
    if (total > 0) {
      donutData.push({ name: ASSET_CATEGORY_LABELS[category], value: total, color: CATEGORY_COLORS[category] });
    }
  }

  const isEmpty = store.assets.length === 0 && summary.walletsTotal === 0 && summary.portfolio.market_value === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Aset"
        description="Pantau aset non-kas Anda. Kas dompet dan portofolio saham tampil sebagai kategori turunan agar tidak tercatat ganda."
        actions={
          <Button
            type="button"
            size="sm"
            className="h-10 rounded-xl px-3.5"
            onClick={() => setDialog({ open: true, editing: null })}
          >
            <Plus className="size-4" aria-hidden="true" />
            Tambah Aset
          </Button>
        }
      />

      {isEmpty ? (
        <EmptyState
          icon={<DynamicIcon name="wallet" className="size-5" />}
          title="Belum ada aset tercatat"
          description="Tambahkan aset non-kas pertama, misalnya emas, reksa dana, atau properti. Saldo dompet dan saham akan otomatis tampil di sini setelah Anda mencatatnya."
          action={
            <Button
              type="button"
              size="sm"
              className="rounded-xl"
              onClick={() => setDialog({ open: true, editing: null })}
            >
              <Plus className="size-4" aria-hidden="true" />
              Tambah aset pertama
            </Button>
          }
          className="py-14"
        />
      ) : (
        <>
          <section aria-label="Ringkasan aset" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              featured
              label="Total Nilai Aset"
              value={<Money value={totalAssets} />}
              sublabel="Kas + aset non-kas + nilai pasar saham"
            />
            <KpiCard
              label="Kas & Tabungan"
              value={<Money value={summary.walletsTotal} />}
              sublabel="Kategori turunan dari dompet aktif"
            />
            <KpiCard
              label="Saham"
              value={<Money value={summary.portfolio.market_value} />}
              sublabel="Kategori turunan dari nilai pasar portofolio"
            />
            <KpiCard
              label="Aset Non-Kas"
              value={<Money value={summary.nonCash} />}
              sublabel={
                summary.unvalued.length > 0
                  ? `${store.assets.length} aset · ${summary.unvalued.length} belum divaluasi`
                  : `${store.assets.length} aset · ${summary.presentCategories.size} jenis aset`
              }
            />
          </section>

          {summary.unvalued.length > 0 ? (
            <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>
                {summary.unvalued.length} aset belum divaluasi ({summary.unvalued.map((asset) => asset.name).join(", ")}).
                Aset tersebut tidak dihitung dalam total sampai Anda memperbarui nilai saat ini.
              </p>
            </div>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard
              title="Bagaimana distribusi aset Anda?"
              description="Termasuk kategori turunan Kas & Tabungan dan Saham."
              summary={`Total aset ${format(totalAssets)} dengan ${donutData.length} kategori.`}
              table={
                <table className="w-full text-left text-xs">
                  <thead className="text-muted-foreground">
                    <tr className="border-b border-line">
                      <th className="py-2 pr-3 font-medium">Kategori</th>
                      <th className="py-2 pr-3 text-right font-medium">Nilai</th>
                      <th className="py-2 text-right font-medium">Porsi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {donutData.map((item) => (
                      <tr key={item.name} className="border-b border-line/60">
                        <td className="py-2 pr-3 text-ink">{item.name}</td>
                        <td className="py-2 pr-3 text-right">
                          <Money value={item.value} />
                        </td>
                        <td className="tabular py-2 text-right text-muted-foreground">
                          {totalAssets > 0 ? formatPercent((item.value / totalAssets) * 100) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              }
            >
              {donutData.length === 0 ? (
                <EmptyState title="Belum ada nilai aset" description="Tambahkan aset atau catat saldo dompet." />
              ) : (
                <>
                  <DonutChart data={donutData} />
                  <ul className="mt-3 space-y-2">
                    {donutData.map((item) => (
                      <li key={item.name} className="flex items-center gap-2 text-xs">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">{item.name}</span>
                        <span className="tabular font-medium text-ink">{format(item.value)}</span>
                        <span className="tabular w-12 text-right text-muted-foreground">
                          {totalAssets > 0 ? formatPercent((item.value / totalAssets) * 100) : "—"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </ChartCard>

            <section className="card-panel p-5 lg:col-span-2">
              <div className="mb-4 space-y-1">
                <h2 className="text-base font-semibold text-ink">Profil likuiditas</h2>
                <p className="text-xs text-muted-foreground">
                  Seberapa cepat aset Anda bisa dicairkan menjadi uang tunai.
                </p>
              </div>
              <div className="space-y-4">
                {(["liquid", "semi", "illiquid"] as LiquidityBucket[]).map((bucket) => {
                  const amount = roundMoney(summary.liquidity[bucket]);
                  const pct = summary.totalLiquidity.gt(0)
                    ? roundPct(summary.liquidity[bucket].div(summary.totalLiquidity).mul(100))
                    : 0;
                  return (
                    <div key={bucket} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <StatusBadge tone={bucket === "liquid" ? "success" : bucket === "semi" ? "info" : "neutral"}>
                            {LIQUIDITY_LABELS[bucket]}
                          </StatusBadge>
                          <span className="text-xs text-muted-foreground">{LIQUIDITY_HINTS[bucket]}</span>
                        </div>
                        <span className="tabular text-sm font-semibold text-ink">
                          <Money value={amount} />{" "}
                          <span className="text-xs font-normal text-muted-foreground">
                            ({summary.totalLiquidity.gt(0) ? formatPercent(pct) : "—"})
                          </span>
                        </span>
                      </div>
                      <ProgressLine
                        value={pct}
                        label={`Porsi ${LIQUIDITY_LABELS[bucket]}`}
                        color={
                          bucket === "liquid" ? "var(--primary)" : bucket === "semi" ? "var(--brand-blue)" : "#64748B"
                        }
                      />
                    </div>
                  );
                })}
              </div>
              <p className="mt-4 text-xs text-muted-foreground">
                {summary.presentCategories.size} jenis aset aktif dari {store.assets.length} aset non-kas,{" "}
                {summary.walletsTotal > 0 ? "kas dompet" : "tanpa kas dompet"}, dan{" "}
                {summary.portfolio.holdings.length > 0 ? `${summary.portfolio.holdings.length} saham` : "tanpa saham"}.
              </p>
            </section>
          </div>

          <section className="card-panel p-4 sm:p-5">
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-ink">Daftar aset non-kas</h2>
                <p className="text-xs text-muted-foreground">
                  {filteredAssets.length} dari {store.assets.length} aset. Perubahan nilai = nilai saat ini − harga
                  perolehan.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Cari aset" htmlFor="asset-search">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      id="asset-search"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Nama atau catatan"
                      className="h-10 rounded-xl border-line bg-surface-2 pl-9 pr-3 text-sm text-ink"
                    />
                  </div>
                </Field>
                <Field label="Kategori" htmlFor="asset-filter-category">
                  <select
                    id="asset-filter-category"
                    className="field-base h-10"
                    value={categoryFilter}
                    onChange={(event) => setCategoryFilter(event.target.value as "all" | AssetCategory)}
                  >
                    <option value="all">Semua kategori</option>
                    {ASSET_CATEGORIES.map((item) => (
                      <option key={item} value={item}>
                        {ASSET_CATEGORY_LABELS[item]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Urutkan" htmlFor="asset-sort">
                  <select
                    id="asset-sort"
                    className="field-base h-10"
                    value={sort}
                    onChange={(event) => setSort(event.target.value as SortKey)}
                  >
                    <option value="value_desc">Nilai terbesar</option>
                    <option value="change_desc">Perubahan terbesar</option>
                    <option value="date_desc">Tanggal beli terbaru</option>
                    <option value="name_asc">Nama A–Z</option>
                  </select>
                </Field>
              </div>
            </div>

            {store.assets.length === 0 ? (
              <EmptyState
                title="Belum ada aset non-kas"
                description="Kas & Tabungan dan Saham sudah tampil sebagai kategori turunan. Tambahkan aset non-kas untuk melengkapinya."
                action={
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-xl"
                    onClick={() => setDialog({ open: true, editing: null })}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Tambah aset
                  </Button>
                }
              />
            ) : filteredAssets.length === 0 ? (
              <EmptyState
                title="Tidak ada aset yang cocok"
                description="Coba kata kunci atau kategori lain."
                action={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-xl border-line"
                    onClick={() => {
                      setSearch("");
                      setCategoryFilter("all");
                    }}
                  >
                    Reset filter
                  </Button>
                }
              />
            ) : (
              <ul className="space-y-3">
                {filteredAssets.map((asset) => {
                  const Icon = ASSET_CATEGORY_ICONS[asset.category];
                  const valued = asset.current_value !== null;
                  const gain = valued ? roundMoney(D(asset.current_value ?? 0).minus(asset.purchase_price)) : null;
                  const gainPct =
                    gain !== null && asset.purchase_price > 0
                      ? roundPct(D(gain).div(asset.purchase_price).mul(100))
                      : null;
                  const sharePct =
                    valued && totalAssets > 0 ? roundPct(D(asset.current_value ?? 0).div(totalAssets).mul(100)) : null;
                  return (
                    <li key={asset.id} className="rounded-2xl border border-line bg-surface-2/40 p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 items-start gap-3">
                          <IconBadge icon={<Icon className="size-4" />} color={CATEGORY_COLORS[asset.category]} />
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="truncate text-sm font-semibold text-ink">{asset.name}</h3>
                              <StatusBadge tone="neutral">{ASSET_CATEGORY_LABELS[asset.category]}</StatusBadge>
                              {asset.auto_valuation ? <StatusBadge tone="info">Otomatis</StatusBadge> : null}
                              {!valued ? <StatusBadge tone="warning">Belum divaluasi</StatusBadge> : null}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {asset.quantity.toLocaleString("id-ID", { maximumFractionDigits: 4 })} {asset.unit} · Beli{" "}
                              {formatDateID(asset.purchase_date)}
                              {asset.valuation_updated_at
                                ? ` · Valuasi ${formatDateID(asset.valuation_updated_at)}`
                                : ""}
                            </p>
                            {asset.notes ? <p className="text-xs text-muted-foreground">{asset.notes}</p> : null}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 self-end sm:self-start">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-9 rounded-xl border-line"
                            onClick={() => setValuationTarget(asset)}
                          >
                            <History className="size-4" aria-hidden="true" />
                            Valuasi
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-9 text-muted-foreground hover:text-ink"
                            aria-label={`Edit aset ${asset.name}`}
                            onClick={() => setDialog({ open: true, editing: asset })}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-9 text-muted-foreground hover:text-danger"
                            aria-label={`Hapus aset ${asset.name}`}
                            onClick={() => setDeleteTarget(asset)}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 text-xs sm:grid-cols-4">
                        <div>
                          <p className="text-muted-foreground">Harga perolehan</p>
                          <Money value={asset.purchase_price} className="mt-0.5 block text-sm font-semibold text-ink" />
                        </div>
                        <div>
                          <p className="text-muted-foreground">Nilai saat ini</p>
                          {valued ? (
                            <Money
                              value={asset.current_value ?? 0}
                              className="mt-0.5 block text-sm font-semibold text-ink"
                            />
                          ) : (
                            <span className="mt-0.5 block text-sm font-semibold text-warning">Belum divaluasi</span>
                          )}
                        </div>
                        <div>
                          <p className="text-muted-foreground">Perubahan nilai</p>
                          {gain !== null ? (
                            <span
                              className={cn(
                                "tabular mt-0.5 flex items-center gap-1 text-sm font-semibold",
                                gain >= 0 ? "text-primary" : "text-danger",
                              )}
                            >
                              {gain >= 0 ? (
                                <ArrowUpRight className="size-3.5" aria-hidden="true" />
                              ) : (
                                <ArrowDownRight className="size-3.5" aria-hidden="true" />
                              )}
                              <Money value={gain} signed />
                              <span className="text-xs font-normal">
                                ({gainPct === null ? "—" : `${gainPct >= 0 ? "+" : "−"}${formatPercent(Math.abs(gainPct))}`})
                              </span>
                            </span>
                          ) : (
                            <span className="mt-0.5 block text-sm text-muted-foreground">—</span>
                          )}
                        </div>
                        <div>
                          <p className="text-muted-foreground">Porsi total aset</p>
                          <span className="tabular mt-0.5 block text-sm font-semibold text-ink">
                            {sharePct === null ? "—" : formatPercent(sharePct)}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <p className="text-xs text-muted-foreground">
            Perubahan nilai = nilai saat ini − harga perolehan. Persentase memakai harga perolehan sebagai penyebut.
            Menghapus aset tidak mengubah snapshot kekayaan historis.
          </p>
        </>
      )}

      {dialog.open ? (
        <AssetDialog
          key={dialog.editing?.id ?? "new"}
          editing={dialog.editing}
          onClose={() => setDialog({ open: false, editing: null })}
        />
      ) : null}

      {valuationTarget ? (
        <ValuationDialog key={valuationTarget.id} asset={valuationTarget} onClose={() => setValuationTarget(null)} />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Hapus aset?"
        description={
          deleteTarget
            ? `Aset "${deleteTarget.name}" beserta riwayat valuasinya akan dihapus permanen. Snapshot kekayaan historis tidak diubah.`
            : ""
        }
        confirmLabel="Hapus aset"
        onConfirm={() => {
          if (!deleteTarget) return;
          const result = deleteAsset(deleteTarget.id);
          if (result.ok) toast.success(result.message ?? "Aset dihapus.");
          else toast.error(result.error ?? "Aset gagal dihapus.");
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
