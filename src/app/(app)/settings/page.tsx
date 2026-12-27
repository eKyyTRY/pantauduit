"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  Check,
  CreditCard,
  Crown,
  Database,
  Download,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  ConfirmDialog,
  Field,
  IconBadge,
  PageHeader,
  ProgressLine,
  SegmentedControl,
  StatusBadge,
} from "@/components/controls";
import { DynamicIcon } from "@/components/icons";
import { RemindersSettings } from "@/components/app/reminders-settings";
import { PwaInstallCard } from "@/components/pwa-install";
import { CountrySelect, LanguageSelect } from "@/components/country-select";
import { PhoneInput } from "@/components/phone-input";
import { PageSkeleton } from "@/components/states";
import { ColorPicker } from "@/components/color-picker";
import { HCaptchaWidget } from "@/components/hcaptcha-widget";
import { ModernSelect } from "@/components/modern-select";
import { getSubscriptionInfoAction, type SubscriptionInfo } from "@/app/actions/finance";
import { PLAN_NAMES } from "@/lib/entitlements";
import { useStore } from "@/lib/store";
import { isHcaptchaEnabled } from "@/lib/hcaptcha";
import { formatDateID, formatDateTimeID, todayISO } from "@/lib/format";
import {
  CATEGORY_ICONS,
  countryByCurrency,
  CURRENCY_OPTIONS,
  isValidHexColor,
  PALETTE,
  passwordIssue,
  type CategoryFormInput,
} from "@/lib/validation";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import type { Category, CategoryType, CurrencyCode, LanguageCode } from "@/lib/types";

type SettingsTab =
  | "profile"
  | "categories"
  | "reminders"
  | "preferences"
  | "subscription"
  | "security"
  | "integrations";

const TABS: Array<{ value: SettingsTab; label: string }> = [
  { value: "profile", label: "Profil" },
  { value: "categories", label: "Kategori" },
  { value: "reminders", label: "Pengingat" },
  { value: "preferences", label: "Preferensi" },
  { value: "subscription", label: "Langganan" },
  { value: "security", label: "Keamanan" },
  { value: "integrations", label: "Integrasi" },
];

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file avatar."));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

function AvatarCropDialog({
  src,
  busy,
  onCancel,
  onConfirm,
}: {
  src: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (dataUrl: string) => void;
}) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number } | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [boxSize, setBoxSize] = useState(280);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const image = new Image();
    image.onload = () => {
      setDims({ w: image.naturalWidth, h: image.naturalHeight });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    image.src = src;
    imgRef.current = image;
  }, [src]);

  useEffect(() => {
    const node = boxRef.current;
    if (!node) return;
    const update = () => setBoxSize(node.clientWidth || 280);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const baseScale = dims ? Math.max(boxSize / dims.w, boxSize / dims.h) : 1;
  const scale = baseScale * zoom;
  const maxX = dims ? Math.max(0, (dims.w * scale - boxSize) / 2) : 0;
  const maxY = dims ? Math.max(0, (dims.h * scale - boxSize) / 2) : 0;

  const clampOffset = (x: number, y: number, mx = maxX, my = maxY) => ({
    x: Math.max(-mx, Math.min(mx, x)),
    y: Math.max(-my, Math.min(my, y)),
  });

  const handleZoom = (nextZoom: number) => {
    setZoom(nextZoom);
    if (!dims) return;
    const nextScale = baseScale * nextZoom;
    const nextMaxX = Math.max(0, (dims.w * nextScale - boxSize) / 2);
    const nextMaxY = Math.max(0, (dims.h * nextScale - boxSize) / 2);
    setOffset((prev) => clampOffset(prev.x, prev.y, nextMaxX, nextMaxY));
  };

  const handleConfirm = () => {
    const image = imgRef.current;
    if (!image || !dims) return;
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context) return;
    const sourceSize = Math.min(dims.w, dims.h, boxSize / scale);
    const sx = Math.max(0, Math.min(dims.w - sourceSize, dims.w / 2 - offset.x / scale - sourceSize / 2));
    const sy = Math.max(0, Math.min(dims.h - sourceSize, dims.h / 2 - offset.y / scale - sourceSize / 2));
    context.drawImage(image, sx, sy, sourceSize, sourceSize, 0, 0, 256, 256);
    onConfirm(canvas.toDataURL("image/jpeg", 0.88));
  };

  const imgLeft = boxSize / 2 + offset.x - ((dims?.w ?? 0) * scale) / 2;
  const imgTop = boxSize / 2 + offset.y - ((dims?.h ?? 0) * scale) / 2;

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onCancel()}>
      <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:p-5 sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">Atur posisi avatar</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Geser gambar untuk mengatur posisi, lalu atur zoom sesuai keinginan.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div
            ref={boxRef}
            role="application"
            aria-label="Area crop avatar"
            className={cn(
              "relative mx-auto aspect-square w-full max-w-[280px] touch-none overflow-hidden rounded-full border border-line bg-surface-2",
              dragging ? "cursor-grabbing" : "cursor-grab",
            )}
            onPointerDown={(event) => {
              if (!dims) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              dragRef.current = {
                pointerId: event.pointerId,
                startX: event.clientX,
                startY: event.clientY,
                originX: offset.x,
                originY: offset.y,
              };
              setDragging(true);
            }}
            onPointerMove={(event) => {
              const drag = dragRef.current;
              if (!drag || drag.pointerId !== event.pointerId) return;
              setOffset(
                clampOffset(
                  drag.originX + (event.clientX - drag.startX),
                  drag.originY + (event.clientY - drag.startY),
                ),
              );
            }}
            onPointerUp={(event) => {
              if (dragRef.current?.pointerId === event.pointerId) {
                dragRef.current = null;
                setDragging(false);
              }
            }}
            onPointerCancel={() => {
              dragRef.current = null;
              setDragging(false);
            }}
          >
            {dims ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={src}
                alt="Pratinjau avatar"
                draggable={false}
                className="pointer-events-none absolute max-w-none select-none"
                style={{
                  width: dims.w * scale,
                  height: dims.h * scale,
                  left: imgLeft,
                  top: imgTop,
                }}
              />
            ) : null}
          </div>
          <div className="space-y-2">
            <label htmlFor="avatar-zoom" className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Zoom</span>
              <span className="tabular">{zoom.toFixed(1)}×</span>
            </label>
            <input
              id="avatar-zoom"
              type="range"
              min={1}
              max={3}
              step={0.01}
              value={zoom}
              onChange={(event) => handleZoom(Number(event.target.value))}
              className="w-full accent-[var(--primary)]"
            />
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-xl border-line sm:h-10"
              disabled={busy}
              onClick={onCancel}
            >
              Batal
            </Button>
            <Button
              type="button"
              className="h-11 rounded-xl px-4 sm:h-10"
              disabled={busy || !dims}
              onClick={handleConfirm}
            >
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              {busy ? "Menyimpan..." : "Simpan avatar"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CD";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function ProfileTab() {
  const { store, session, updateProfile } = useStore();
  const { t } = useI18n();
  const [name, setName] = useState(store.profile.full_name);
  const [phone, setPhone] = useState(store.profile.phone ?? "");
  const [error, setError] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    setSaving(true);
    const result = await updateProfile({ full_name: name, phone });
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Profil gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Profil diperbarui.");
  };

  const handleAvatar = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setAvatarError(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setAvatarError("Avatar harus berupa gambar JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError("Ukuran avatar maksimal 2 MB.");
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setCropSrc(dataUrl);
    } catch (uploadError) {
      setAvatarError(uploadError instanceof Error ? uploadError.message : "Avatar gagal diproses.");
    }
  };

  const saveCroppedAvatar = async (dataUrl: string) => {
    if (avatarBusy) return;
    setAvatarBusy(true);
    setAvatarError(null);
    try {
      const result = await updateProfile({ avatar_url: dataUrl });
      if (!result.ok) {
        setAvatarError(result.error ?? "Avatar gagal disimpan.");
        return;
      }
      setCropSrc(null);
      toast.success("Avatar diperbarui.");
    } finally {
      setAvatarBusy(false);
    }
  };

  const email = session?.email ?? store.profile.email;

  return (
    <div className="space-y-4">
    <section className="card-panel overflow-hidden">
      <div className="relative overflow-hidden border-b border-line bg-gradient-to-br from-primary/12 via-surface-2/70 to-transparent p-4 sm:p-6">
        <div
          className="pointer-events-none absolute -right-12 -top-20 size-56 rounded-full bg-primary/15 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-primary/30 bg-surface-2 text-xl font-bold text-ink shadow-[0_12px_30px_-12px_rgba(52,217,163,0.55)]">
            {store.profile.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={store.profile.avatar_url}
                alt="Avatar pengguna"
                className="size-full object-cover"
              />
            ) : (
              initials(store.profile.full_name)
            )}
          </div>
          <div className="min-w-0 space-y-1.5">
            <p className="truncate text-lg font-semibold tracking-tight text-ink">
              {store.profile.full_name || "Pengguna"}
            </p>
            <p className="truncate text-sm text-muted-foreground">{email || "Belum ada email"}</p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
              <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
              Akun aktif
            </span>
          </div>
        </div>
      </div>

      <div className="grid gap-5 p-4 sm:p-6 lg:grid-cols-[260px_1fr]">
        <div className="space-y-3 rounded-2xl border border-line bg-surface-2/40 p-4">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold tracking-tight text-ink">{t("Foto profil")}</h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t("Tampil di dashboard dan ruang bersama. JPG, PNG, atau WebP, maks 2 MB.")}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <label
              htmlFor="avatar-upload"
              className={cn(
                "inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:border-primary/50 sm:h-10",
                avatarBusy && "pointer-events-none opacity-60",
              )}
            >
              {avatarBusy ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="size-4" aria-hidden="true" />
              )}
              {avatarBusy ? t("Memproses...") : t("Unggah avatar")}
            </label>
            <input
              id="avatar-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={handleAvatar}
            />
            {store.profile.avatar_url ? (
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-xl border-line"
                onClick={() => {
                  void (async () => {
                    const result = await updateProfile({ avatar_url: null });
                    if (result.ok) toast.success("Avatar dihapus.");
                    else setAvatarError(result.error ?? "Avatar gagal dihapus.");
                  })();
                }}
              >
                {t("Hapus avatar")}
              </Button>
            ) : null}
          </div>
          {avatarError ? (
            <p role="alert" className="text-xs text-danger">
              {avatarError}
            </p>
          ) : null}
        </div>

        <form onSubmit={(event) => void handleSave(event)} className="min-w-0 space-y-5" noValidate>
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold tracking-tight text-ink">{t("Informasi pribadi")}</h3>
            <p className="text-xs text-muted-foreground">{t("Perbarui nama dan preferensi tampilan akun Anda.")}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("Nama panggilan")} htmlFor="profile-name">
              <Input
                id="profile-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={60}
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <Field label={t("Nomor telepon")} htmlFor="profile-phone" hint={t("Pilih kode negara, angka otomatis diformat.")}>
              <PhoneInput
                id="profile-phone"
                value={phone}
                onChange={setPhone}
                defaultCurrency={store.profile.currency}
                autoComplete="tel"
              />
            </Field>
            <Field label={t("Email")} htmlFor="profile-email" hint={t("Email tidak dapat diubah dari halaman ini.")}>
              <Input
                id="profile-email"
                value={email}
                readOnly
                disabled
                className="h-10 rounded-xl border-line bg-surface-2/60 px-3 text-sm text-muted-foreground"
              />
            </Field>
            <Field label={t("Zona waktu")} htmlFor="profile-timezone" hint={t("Semua transaksi dan pengingat memakai WIB.")}>
              <ModernSelect
                id="profile-timezone"
                className="h-10"
                value="Asia/Jakarta"
                ariaLabel={t("Zona waktu")}
                disabled
                onChange={() => undefined}
                options={[{ value: "Asia/Jakarta", label: "Asia/Jakarta (WIB)" }]}
              />
            </Field>
            <Field label={t("Mata uang")} htmlFor="profile-currency" hint={t("Ubah di tab Preferensi.")}>
              <ModernSelect
                id="profile-currency"
                className="h-10"
                value={store.profile.currency}
                ariaLabel={t("Mata uang")}
                disabled
                onChange={() => undefined}
                options={CURRENCY_OPTIONS.filter((item) => item.code === store.profile.currency).map((item) => ({
                  value: item.code,
                  label: `${item.flag} ${item.label}`,
                }))}
              />
            </Field>
          </div>
          {error ? (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">{t("Perubahan disimpan ke akun Anda dan langsung diterapkan.")}</p>
            <Button type="submit" className="h-10 rounded-xl px-5" disabled={saving}>
              {saving ? t("Menyimpan...") : t("Simpan profil")}
            </Button>
          </div>
        </form>
      </div>

      {cropSrc ? (
        <AvatarCropDialog
          src={cropSrc}
          busy={avatarBusy}
          onCancel={() => setCropSrc(null)}
          onConfirm={(dataUrl) => void saveCroppedAvatar(dataUrl)}
        />
      ) : null}
    </section>
    <PwaInstallCard />
    </div>
  );
}

function CategoryDialog({
  editing,
  defaultType,
  onClose,
}: {
  editing: Category | null;
  defaultType: CategoryType;
  onClose: () => void;
}) {
  const { saveCategory } = useStore();
  const [name, setName] = useState(editing?.name ?? "");
  const [type, setType] = useState<CategoryType>(editing?.type ?? defaultType);
  const [color, setColor] = useState(
    editing?.color && isValidHexColor(editing.color) ? editing.color.toUpperCase() : PALETTE[0],
  );
  const [icon, setIcon] = useState(editing?.icon ?? "tag");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    if (!name.trim()) {
      setError("Nama kategori wajib diisi.");
      return;
    }
    const input: CategoryFormInput = { name, type, color, icon };
    setSaving(true);
    const result = await saveCategory(input, editing?.id);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Kategori gagal disimpan.");
      return;
    }
    toast.success(result.message ?? "Kategori disimpan.");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">
            {editing ? "Ubah kategori" : "Tambah kategori"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Nama kategori unik per jenis (tidak membedakan huruf besar-kecil).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
          <Field label="Nama kategori" htmlFor="category-name" error={error}>
            <Input
              id="category-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Contoh: Kopi"
              maxLength={40}
              className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
            />
          </Field>
          <Field label="Jenis kategori" htmlFor="category-type">
            <ModernSelect
              id="category-type"
              className="h-10"
              value={type}
              ariaLabel="Jenis kategori"
              disabled={Boolean(editing)}
              onChange={(next) => setType(next as CategoryType)}
              options={[
                { value: "expense", label: "Pengeluaran" },
                { value: "income", label: "Pemasukan" },
              ]}
            />
          </Field>
          <Field label="Warna" htmlFor="category-color">
            <ColorPicker
              id="category-color"
              value={color}
              onChange={setColor}
              ariaLabel="Pilih warna kategori"
            />
          </Field>
          <Field label="Ikon" htmlFor="category-icon">
            <div id="category-icon" className="flex flex-wrap gap-2" role="group" aria-label="Pilih ikon kategori">
              {CATEGORY_ICONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-label={`Ikon ${item}`}
                  aria-pressed={icon === item}
                  onClick={() => setIcon(item)}
                  className={cn(
                    "inline-flex size-11 items-center justify-center rounded-xl border transition-colors sm:size-9",
                    icon === item
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-line bg-surface-2 text-muted-foreground hover:text-ink",
                  )}
                >
                  <DynamicIcon name={item} className="size-4" />
                </button>
              ))}
            </div>
          </Field>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="h-10 rounded-xl border-line" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" className="h-10 rounded-xl" disabled={saving}>
              {saving ? "Menyimpan..." : editing ? "Simpan perubahan" : "Tambah kategori"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CategoriesTab() {
  const { store, archiveCategory, deleteCategory } = useStore();
  const [type, setType] = useState<CategoryType>("expense");
  const [dialog, setDialog] = useState<{ editing: Category | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);

  const categories = useMemo(
    () =>
      store.categories
        .filter((category) => category.type === type)
        .sort((a, b) => Number(a.is_archived) - Number(b.is_archived) || a.sort_order - b.sort_order),
    [store.categories, type],
  );

  const usageCount = (categoryId: string) =>
    store.transactions.filter((tx) => tx.category_id === categoryId).length;

  const targetUsed = deleteTarget ? usageCount(deleteTarget.id) : 0;

  return (
    <section className="card-panel space-y-4 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-tight text-ink">Kategori</h2>
        <Button type="button" size="sm" className="h-9 rounded-lg px-3" onClick={() => setDialog({ editing: null })}>
          <Plus className="size-4" aria-hidden="true" />
          Tambah
        </Button>
      </div>

      <SegmentedControl
        ariaLabel="Jenis kategori yang dikelola"
        value={type}
        onChange={setType}
        options={[
          { value: "expense", label: "Pengeluaran" },
          { value: "income", label: "Pemasukan" },
        ]}
      />

      <ul className="divide-y divide-line">
        {categories.map((category) => {
          const used = usageCount(category.id);
          return (
            <li key={category.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <IconBadge
                  icon={<DynamicIcon name={category.icon} className="size-4" />}
                  color={category.color}
                  className={cn("size-9 rounded-lg", category.is_archived && "opacity-60")}
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("truncate text-sm font-medium", category.is_archived ? "text-muted-foreground" : "text-ink")}>
                      {category.name}
                    </span>
                    {category.is_default ? <StatusBadge tone="neutral">Bawaan</StatusBadge> : null}
                    {category.is_archived ? <StatusBadge tone="warning">Arsip</StatusBadge> : null}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {used} transaksi
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 self-end sm:self-auto">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                  aria-label={`Ubah kategori ${category.name}`}
                  onClick={() => setDialog({ editing: category })}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </Button>
                {category.is_archived ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 text-muted-foreground hover:text-primary sm:size-9"
                    aria-label={`Aktifkan kembali kategori ${category.name}`}
                    onClick={() => {
                      void (async () => {
                        const result = await archiveCategory(category.id, false);
                        if (result.ok) toast.success(result.message ?? "Kategori diaktifkan kembali.");
                        else toast.error(result.error ?? "Kategori gagal diperbarui.");
                      })();
                    }}
                  >
                    <ArchiveRestore className="size-4" aria-hidden="true" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 text-muted-foreground hover:text-ink sm:size-9"
                    aria-label={`Arsipkan kategori ${category.name}`}
                    onClick={() => {
                      void (async () => {
                        const result = await archiveCategory(category.id, true);
                        if (result.ok) toast.success(result.message ?? "Kategori diarsipkan.");
                        else toast.error(result.error ?? "Kategori gagal diperbarui.");
                      })();
                    }}
                  >
                    <Archive className="size-4" aria-hidden="true" />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 text-muted-foreground hover:text-danger sm:size-9"
                  aria-label={`Hapus kategori ${category.name}`}
                  onClick={() => setDeleteTarget(category)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      {dialog ? (
        <CategoryDialog
          key={dialog.editing?.id ?? `new-${type}`}
          editing={dialog.editing}
          defaultType={type}
          onClose={() => setDialog(null)}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={targetUsed > 0 ? "Kategori sudah dipakai transaksi" : "Hapus kategori?"}
        description={
          deleteTarget
            ? targetUsed > 0
              ? `Dipakai ${targetUsed} transaksi. Arsipkan agar tidak muncul di form baru.`
              : `"${deleteTarget.name}" akan dihapus permanen.`
            : ""
        }
        confirmLabel={targetUsed > 0 ? "Arsipkan" : "Hapus"}
        destructive={targetUsed === 0}
        onConfirm={() => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          setDeleteTarget(null);
          void (async () => {
            if (targetUsed > 0) {
              const result = await archiveCategory(target.id, true);
              if (result.ok) toast.success(result.message ?? "Kategori diarsipkan.");
              else toast.error(result.error ?? "Kategori gagal diarsipkan.");
            } else {
              const result = await deleteCategory(target.id);
              if (result.ok) toast.success(result.message ?? "Kategori dihapus.");
              else toast.error(result.error ?? "Kategori gagal dihapus.");
            }
          })();
        }}
      />
    </section>
  );
}

function PreferencesTab() {
  const { store, setHideBalances, importBackup, updateProfile } = useStore();
  const { t } = useI18n();
  const [pendingBackup, setPendingBackup] = useState<{ raw: unknown; name: string } | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [currencyBusy, setCurrencyBusy] = useState(false);
  const [languageBusy, setLanguageBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleCurrencyChange = async (currency: CurrencyCode) => {
    if (currencyBusy) return;
    setCurrencyBusy(true);
    const country = countryByCurrency(currency);
    const result = await updateProfile({ currency, locale: country.language });
    setCurrencyBusy(false);
    if (result.ok) toast.success("Negara, mata uang, dan bahasa disimpan.");
    else toast.error(result.error ?? "Preferensi gagal disimpan.");
  };

  const handleLanguageChange = async (locale: LanguageCode) => {
    if (languageBusy) return;
    setLanguageBusy(true);
    const result = await updateProfile({ locale });
    setLanguageBusy(false);
    if (result.ok) toast.success("Bahasa diperbarui.");
    else toast.error(result.error ?? "Bahasa gagal disimpan.");
  };

  const downloadBackup = () => {
    try {
      const payload = JSON.stringify(store, null, 2);
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `PantauDuit_Backup_${todayISO()}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success("File backup berhasil diunduh.");
    } catch {
      toast.error("Backup gagal dibuat.");
    }
  };

  const handleBackupFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBackupError(null);
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (!parsed || typeof parsed !== "object") throw new Error("Format backup tidak dikenali.");
      setPendingBackup({ raw: parsed, name: file.name });
    } catch (error) {
      setBackupError(error instanceof Error ? error.message : "File backup tidak dapat dibaca.");
    }
  };

  const applyBackup = async () => {
    if (!pendingBackup || backupBusy) return;
    setBackupBusy(true);
    const result = await importBackup(pendingBackup.raw);
    setBackupBusy(false);
    if (!result.ok) {
      setBackupError(result.error ?? "Backup gagal diimpor.");
      setPendingBackup(null);
      return;
    }
    setPendingBackup(null);
    toast.success(result.message ?? "Data backup berhasil diimpor.");
  };

  return (
    <div className="space-y-4">
      <section className="card-panel space-y-4 p-4 sm:p-5">
        <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Preferensi")}</h2>
        <div className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface-2/50 p-3.5">
          <p className="text-sm font-medium text-ink">{t("Mode privasi")}</p>
          <Switch
            checked={store.profile.hide_balances}
            onCheckedChange={(checked) => {
              void (async () => {
                const result = await setHideBalances(Boolean(checked));
                if (result.ok) toast.success(checked ? "Mode privasi aktif." : "Mode privasi nonaktif.");
                else toast.error(result.error ?? "Preferensi gagal disimpan.");
              })();
            }}
            aria-label={t("Sembunyikan saldo secara default")}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label={t("Negara & mata uang")}
            htmlFor="pref-currency"
            hint={t("Nominal ditampilkan dalam mata uang pilihan memakai kurs perkiraan. Pembukuan tetap IDR.")}
          >
            <CountrySelect
              id="pref-currency"
              value={store.profile.currency}
              onChange={(next) => void handleCurrencyChange(next)}
              disabled={currencyBusy}
            />
          </Field>
          <Field label={t("Bahasa")} htmlFor="pref-language" hint={t("Bahasa antarmuka diterapkan di seluruh aplikasi.")}>
            <LanguageSelect
              id="pref-language"
              value={store.profile.locale}
              onChange={(next) => void handleLanguageChange(next)}
              disabled={languageBusy}
            />
          </Field>
        </div>
      </section>

      <section className="card-panel space-y-4 p-4 sm:p-5">
        <div className="space-y-1">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold tracking-tight text-ink">
            <Database className="size-4" aria-hidden="true" />
            {t("Backup dan impor data")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t("Unduh seluruh data keuangan sebagai file JSON. Saat impor, data di akun cloud diganti dengan isi backup lalu otomatis tersinkron di semua perangkat.")}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" className="h-11 rounded-xl sm:h-10" onClick={downloadBackup}>
            <Download className="size-4" aria-hidden="true" />
            {t("Unduh backup")}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-xl border-line sm:h-10"
            disabled={backupBusy}
            onClick={() => fileRef.current?.click()}
          >
            {backupBusy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Upload className="size-4" aria-hidden="true" />}
            {t("Impor backup")}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(event) => void handleBackupFile(event)}
          />
        </div>
        {backupError ? (
          <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
            {backupError}
          </p>
        ) : null}
      </section>

      <ConfirmDialog
        open={Boolean(pendingBackup)}
        onOpenChange={(open) => !open && !backupBusy && setPendingBackup(null)}
        title="Impor backup dan ganti data?"
        description={
          pendingBackup
            ? `File "${pendingBackup.name}" akan mengganti seluruh data keuangan di akun ini, lalu disinkronkan ke cloud.`
            : ""
        }
        confirmLabel={backupBusy ? "Mengimpor..." : "Impor dan ganti data"}
        onConfirm={() => void applyBackup()}
      />
    </div>
  );
}

function SecurityTab() {
  const { resetPassword, logout, deleteAccount, authMode } = useStore();
  const router = useRouter();
  const { t } = useI18n();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordFormOpen, setPasswordFormOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const captchaRequired = authMode === "supabase" && isHcaptchaEnabled();

  const resetCaptcha = () => {
    setCaptchaToken(null);
    setCaptchaKey((value) => value + 1);
  };

  const closePasswordForm = () => {
    setPasswordFormOpen(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordError(null);
    if (captchaRequired) resetCaptcha();
  };

  const handlePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setPasswordError(null);
    if (!currentPassword) {
      setPasswordError("Kata sandi saat ini wajib diisi.");
      return;
    }
    const issue = passwordIssue(newPassword);
    if (issue) {
      setPasswordError(issue);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Konfirmasi kata sandi baru tidak cocok.");
      return;
    }
    if (captchaRequired && !captchaToken) {
      setPasswordError("Selesaikan verifikasi keamanan terlebih dahulu.");
      return;
    }
    setPasswordBusy(true);
    const result = await resetPassword(newPassword, currentPassword, undefined, captchaToken ?? undefined);
    setPasswordBusy(false);
    if (!result.ok) {
      setPasswordError(result.error ?? "Kata sandi gagal diubah.");
      if (captchaRequired) resetCaptcha();
      return;
    }
    closePasswordForm();
    toast.success(result.message ?? "Kata sandi diperbarui.");
  };

  return (
    <div className="space-y-4">
      <p className="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-muted-foreground">
        {t(authMode === "local" ? "Sesi aktif di perangkat ini." : "Sesi aman aktif dan tersinkron lintas perangkat.")}
      </p>

      <section className="card-panel p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Ubah kata sandi")}</h2>
            <p className="text-xs text-muted-foreground">{t("Perbarui kata sandi akun Anda.")}</p>
          </div>
          {!passwordFormOpen ? (
            <Button
              type="button"
              variant="outline"
              className="h-10 shrink-0 rounded-xl border-line"
              onClick={() => setPasswordFormOpen(true)}
            >
              <Lock className="size-4" aria-hidden="true" />
              {t("Ubah kata sandi")}
            </Button>
          ) : null}
        </div>
        {passwordFormOpen ? (
          <form onSubmit={handlePassword} className="mt-4 space-y-4 border-t border-line pt-4" noValidate>
            <Field label={t("Kata sandi saat ini")} htmlFor="sec-current">
              <Input
                id="sec-current"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("Kata sandi baru")} htmlFor="sec-new">
                <Input
                  id="sec-new"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                />
              </Field>
              <Field label={t("Ulangi kata sandi baru")} htmlFor="sec-confirm" error={passwordError}>
                <Input
                  id="sec-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
                />
              </Field>
            </div>
            {captchaRequired ? (
              <HCaptchaWidget key={captchaKey} onToken={setCaptchaToken} />
            ) : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-xl border-line"
                disabled={passwordBusy}
                onClick={closePasswordForm}
              >
                {t("Batal")}
              </Button>
              <Button type="submit" className="h-10 rounded-xl px-4" disabled={passwordBusy}>
                {passwordBusy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                {t("Simpan kata sandi")}
              </Button>
            </div>
          </form>
        ) : null}
      </section>

      <section className="card-panel p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-ink">{t("Sesi perangkat")}</h2>
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-xl border-line"
            onClick={() => setLogoutOpen(true)}
          >
            {t("Keluar")}
          </Button>
        </div>
      </section>

      <section className="card-panel border-danger/30 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-danger">
              <TriangleAlert className="size-4" aria-hidden="true" />
              {t("Hapus akun")}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t(authMode === "supabase"
                ? "Akun dan semua data dihapus permanen."
                : "Data akun ini di browser dihapus permanen.")}
            </p>
          </div>
          <Button
            type="button"
            variant="destructive"
            className="h-10 shrink-0 rounded-xl px-4"
            onClick={() => {
              setDeleteConfirmText("");
              setDeleteOpen(true);
            }}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            {t("Hapus akun")}
          </Button>
        </div>
      </section>

      <ConfirmDialog
        open={logoutOpen}
        onOpenChange={setLogoutOpen}
        title="Keluar dari perangkat ini?"
        description="Masuk kembali untuk mengakses data."
        confirmLabel="Keluar"
        destructive={false}
        onConfirm={() => {
          void (async () => {
            await logout();
            toast.success("Anda telah keluar.");
            router.replace("/");
          })();
        }}
      />

      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteOpen(false);
            setDeleteConfirmText("");
          }
        }}
      >
        <DialogContent className="w-[min(calc(100%-1.5rem),calc(100dvw-1.5rem))] rounded-2xl border border-danger/30 bg-surface p-4 sm:p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">Hapus akun permanen?</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Semua data akan dihapus permanen. Ketik{" "}
              <span className="font-semibold text-danger">HAPUS</span> untuk konfirmasi.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Konfirmasi" htmlFor="delete-account-confirm">
              <Input
                id="delete-account-confirm"
                value={deleteConfirmText}
                onChange={(event) => setDeleteConfirmText(event.target.value)}
                placeholder="HAPUS"
                autoComplete="off"
                className="h-10 rounded-xl border-line bg-surface-2 px-3 text-sm text-ink"
              />
            </Field>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-xl border-line"
                onClick={() => {
                  setDeleteOpen(false);
                  setDeleteConfirmText("");
                }}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="h-10 rounded-xl px-4"
                disabled={deleteConfirmText !== "HAPUS" || deleteBusy}
                onClick={() => {
                  if (deleteBusy) return;
                  void (async () => {
                    setDeleteBusy(true);
                    const result = await deleteAccount();
                    setDeleteBusy(false);
                    if (result.ok) {
                      toast.success(result.message ?? "Akun dan seluruh data dihapus.");
                      setDeleteOpen(false);
                      router.replace("/");
                    } else {
                      toast.error(result.error ?? "Akun gagal dihapus.");
                    }
                  })();
                }}
              >
                {deleteBusy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                Hapus akun permanen
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface IntegrationStatus {
  marketData: "mock" | "yahoo" | "provider";
  gold: "mock" | "provider";
  llm: "configured" | "fallback";
  supabase: boolean;
  persistence: string;
  telegram: boolean;
}

function IntegrationsTab() {
  const { store } = useStore();
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const response = await fetch("/api/status", { cache: "no-store" });
        if (!response.ok) throw new Error("status gagal dimuat");
        const payload = (await response.json()) as IntegrationStatus;
        if (!cancelled) {
          setStatus(payload);
          setError(null);
        }
      } catch {
        if (!cancelled) setError("Status integrasi gagal dimuat. Coba lagi.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const latestQuote = store.stocks
    .map((stock) => stock.last_price_at)
    .filter(Boolean)
    .sort()
    .pop();

  return (
    <div className="space-y-4">
      <section className="card-panel space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-ink">Integrasi</h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 rounded-xl border-line"
            disabled={loading}
            onClick={() => {
              setLoading(true);
              setReloadKey((value) => value + 1);
            }}
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="size-4" aria-hidden="true" />
            )}
            Periksa ulang
          </Button>
        </div>

        {error ? (
          <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
            {error}
          </p>
        ) : null}

        {loading && !status ? (
          <p className="text-xs text-muted-foreground">Memuat status integrasi...</p>
        ) : status ? (
          <ul className="space-y-3">
            <li className="flex flex-col gap-2 rounded-xl border border-line bg-surface-2/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink">Penyedia data saham</p>
                <p className="text-xs text-muted-foreground">
                  {status.marketData === "mock"
                    ? "Harga simulasi."
                    : "Penyedia harga pasar aktif, cache 30 detik."}
                </p>
                <p className="text-xs text-muted-foreground">
                  Update:{" "}
                  <span className="font-medium text-ink">
                    {latestQuote ? formatDateTimeID(latestQuote) : "Belum ada"}
                  </span>
                </p>
              </div>
              <StatusBadge tone={status.marketData === "mock" ? "neutral" : "info"}>
                {status.marketData === "mock" ? "Harga simulasi" : "Penyedia aktif"}
              </StatusBadge>
            </li>

            <li className="flex flex-col gap-2 rounded-xl border border-line bg-surface-2/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink">Penyedia harga emas</p>
                <p className="text-xs text-muted-foreground">
                  {status.gold === "mock"
                    ? "Harga simulasi."
                    : "Spot dunia dikonversi ke Rupiah/gram."}
                </p>
                {store.gold_price ? (
                  <p className="text-xs text-muted-foreground">
                    Update:{" "}
                    <span className="font-medium text-ink">{formatDateTimeID(store.gold_price.fetched_at)}</span>
                  </p>
                ) : null}
              </div>
              <StatusBadge tone={status.gold === "mock" ? "neutral" : "info"}>
                {status.gold === "mock" ? "Simulasi" : "Penyedia aktif"}
              </StatusBadge>
            </li>

            <li className="flex flex-col gap-2 rounded-xl border border-line bg-surface-2/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink">Penyedia AI</p>
                <p className="text-xs text-muted-foreground">
                  {status.llm === "configured"
                    ? "Model AI aktif, dibatasi guardrail."
                    : "Mode ringkasan otomatis."}
                </p>
              </div>
              <StatusBadge tone={status.llm === "configured" ? "info" : "neutral"}>
                {status.llm === "configured" ? "Model AI aktif" : "Mode ringkasan otomatis"}
              </StatusBadge>
            </li>

            <li className="flex flex-col gap-2 rounded-xl border border-line bg-surface-2/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink">Penyimpanan &amp; autentikasi</p>
                <p className="text-xs text-muted-foreground">
                  {status.supabase
                    ? status.persistence === "supabase"
                      ? "Tersambung dan tersinkron lintas perangkat."
                      : "Belum aktif, data tersimpan di perangkat ini."
                    : "Belum tersinkron, data tersimpan di perangkat ini."}
                </p>
              </div>
              <StatusBadge tone={status.supabase ? "info" : "warning"}>
                {status.supabase ? "Aktif" : "Mode perangkat"}
              </StatusBadge>
            </li>

            <li className="flex flex-col gap-2 rounded-xl border border-line bg-surface-2/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink">Bot Telegram</p>
                <p className="text-xs text-muted-foreground">
                  {status.telegram
                    ? "Aktif. Tautkan dari Pengingat."
                    : "Belum dikonfigurasi."}
                </p>
              </div>
              <StatusBadge tone={status.telegram ? "info" : "neutral"}>
                {status.telegram ? "Aktif" : "Belum dikonfigurasi"}
              </StatusBadge>
            </li>

            <li className="flex flex-col gap-2 rounded-xl border border-line bg-surface-2/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
                  <Database className="size-4" aria-hidden="true" />
                  Penyimpanan data
                </p>
                <p className="text-xs text-muted-foreground">
                  {status.persistence === "local"
                    ? "Tersimpan aman di perangkat ini."
                    : "Cloud terenkripsi, tersinkron lintas perangkat."}
                </p>
              </div>
              <StatusBadge tone={status.persistence === "local" ? "neutral" : "info"}>
                {status.persistence === "local" ? "Perangkat ini" : "Cloud"}
              </StatusBadge>
            </li>
          </ul>
        ) : null}
      </section>

      <p className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
        <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />
        API key dan rahasia hanya dibaca di server.
      </p>
    </div>
  );
}

function SubscriptionTab() {
  const { plan, entitlements, authMode, refreshPlan } = useStore();
  const { t } = useI18n();
  const [info, setInfo] = useState<SubscriptionInfo | null>(null);
  const [now, setNow] = useState(0);
  const [loading, setLoading] = useState(authMode === "supabase");
  const [error, setError] = useState<string | null>(null);

  const loadInfo = useCallback(async () => {
    if (authMode !== "supabase") {
      setLoading(false);
      return;
    }
    setLoading(true);
    const result = await getSubscriptionInfoAction();
    if (result.ok) {
      setInfo(result.info);
      setNow(Date.now());
      setError(null);
    } else {
      setError(result.error);
    }
    setLoading(false);
  }, [authMode]);

  useEffect(() => {
    // Muat informasi langganan setelah mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadInfo();
    void refreshPlan();
  }, [loadInfo, refreshPlan]);

  const effectivePlan = plan;
  const storedPlan = info?.storedPlan ?? effectivePlan;
  const planName = entitlements.name;
  const storedPlanName = PLAN_NAMES[storedPlan] ?? storedPlan;
  const displayPlanName = storedPlan !== "free" ? storedPlanName : planName;
  const periodStart = info?.currentPeriodStart ? new Date(info.currentPeriodStart) : null;
  const periodEnd = info?.currentPeriodEnd ? new Date(info.currentPeriodEnd) : null;
  const isLifetime = info?.billingCycle === "lifetime" || storedPlan === "catat";
  const lifetimeCatat = info?.lifetimeCatat ?? storedPlan !== "free";
  const expired =
    !isLifetime &&
    storedPlan !== "free" &&
    (info?.status !== "active" || (periodEnd !== null && Number.isFinite(periodEnd.getTime()) && periodEnd.getTime() <= now));
  const isPaid = storedPlan !== "free";
  const totalMs = periodStart && periodEnd ? periodEnd.getTime() - periodStart.getTime() : 0;
  const elapsedMs = periodStart ? now - periodStart.getTime() : 0;
  const progress = expired ? 100 : totalMs > 0 ? Math.min(100, Math.max(0, (elapsedMs / totalMs) * 100)) : 0;
  const remainingDays =
    periodEnd && Number.isFinite(periodEnd.getTime())
      ? Math.max(0, Math.ceil((periodEnd.getTime() - now) / 86_400_000))
      : null;
  const billingCycle = info?.billingCycle ?? "monthly";
  const cycleLabel = isLifetime
    ? "Sekali bayar (selamanya)"
    : billingCycle === "yearly"
      ? "Tahunan (12 bulan)"
      : "Bulanan (1 bulan)";
  const renewHref = `/checkout?plan=${storedPlan === "free" ? "pantau" : storedPlan}&billing=${billingCycle}`;
  const primaryHref = isLifetime || !isPaid ? "/pricing" : renewHref;
  const primaryLabel = isLifetime ? "Upgrade paket" : isPaid ? "Perpanjang" : "Lihat paket";

  const statusTone = expired ? "danger" : isPaid ? "success" : "neutral";
  const statusLabel = expired ? "Kedaluwarsa" : isPaid ? "Aktif" : "Gratis";

  return (
    <div className="space-y-4">
      <section className="card-panel overflow-hidden p-0">
        <div className="relative overflow-hidden border-b border-line bg-gradient-to-br from-primary/[0.14] via-surface to-surface p-5 sm:p-6">
          <div
            className="pointer-events-none absolute -right-12 -top-16 size-48 rounded-full bg-primary/15 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3.5">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-primary/25 bg-primary/12 text-primary shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]">
                <Crown className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{t("Langganan")}</p>
                <h2 className="text-lg font-bold tracking-tight text-ink sm:text-xl">Paket {displayPlanName}</h2>
                <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
                  {isPaid
                    ? isLifetime
                      ? "Paket Catat aktif selamanya setelah pembayaran. Kamu bisa upgrade ke Pantau atau Bareng kapan saja."
                      : expired
                        ? lifetimeCatat
                          ? "Masa langganan Pantau/Bareng sudah habis. Kamu tetap memiliki paket Catat selamanya; perpanjang untuk membuka kembali fitur Pantau/Bareng."
                          : "Masa langganan paket berbayar sudah habis. Perpanjang untuk membuka kembali semua fitur paketmu."
                        : lifetimeCatat
                          ? "Paket berbayar aktif. Setelah masa langganan berakhir, kamu tetap memiliki paket Catat selamanya."
                          : "Paket berbayar aktif. Kelola perpanjangan atau bandingkan paket lain kapan saja."
                    : "Kamu memakai paket Gratis. Upgrade untuk membuka fitur lebih lengkap seperti AI, laporan, dan investasi."}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              <StatusBadge tone="info">Paket {storedPlanName}</StatusBadge>
              <StatusBadge tone={statusTone}>{statusLabel}</StatusBadge>
            </div>
          </div>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          {loading ? (
            <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface-2/40 p-4 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Memuat informasi langganan...
            </div>
          ) : error ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-2xl border border-danger/30 bg-danger/10 p-4 text-xs text-danger sm:flex-row sm:items-center sm:justify-between"
            >
              <span>{error}</span>
              <Button
                type="button"
                variant="outline"
                className="h-9 rounded-xl border-danger/30 bg-transparent text-danger hover:bg-danger/10"
                onClick={() => void loadInfo()}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Coba lagi
              </Button>
            </div>
          ) : null}

          {isPaid && !isLifetime && periodEnd ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                <span>{periodStart ? formatDateID(periodStart.toISOString()) : "-"}</span>
                <span>{formatDateID(periodEnd.toISOString())}</span>
              </div>
              <ProgressLine
                value={progress}
                color={expired ? "var(--danger)" : undefined}
                label="Masa langganan"
              />
              <p className={cn("text-center text-xs font-medium", expired ? "text-danger" : "text-primary")}>
                {expired
                  ? "Masa langganan habis"
                  : remainingDays !== null
                    ? `Masa langganan aktif · sisa ${remainingDays} hari`
                    : "Masa langganan aktif"}
              </p>
            </div>
          ) : null}

          <dl className="grid gap-3 rounded-2xl border border-line bg-surface-2/40 p-4 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-xs text-muted-foreground">Paket</dt>
              <dd className="text-sm font-semibold text-ink">{storedPlanName}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-xs text-muted-foreground">Status</dt>
              <dd className={cn("text-sm font-semibold", expired ? "text-danger" : "text-ink")}>{statusLabel}</dd>
            </div>
            {isPaid ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-xs text-muted-foreground">Siklus</dt>
                  <dd className="text-sm font-semibold text-ink">{cycleLabel}</dd>
                </div>
                {isLifetime ? (
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-xs text-muted-foreground">Masa berlaku</dt>
                    <dd className="text-sm font-semibold text-ink">Selamanya</dd>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-xs text-muted-foreground">{expired ? "Berakhir pada" : "Aktif sampai"}</dt>
                    <dd className={cn("text-sm font-semibold tabular", expired ? "text-danger" : "text-ink")}>
                      {formatDateID(periodEnd?.toISOString())}
                    </dd>
                  </div>
                )}
                {info?.lastOrderId ? (
                  <div className="flex flex-col gap-1 border-t border-line pt-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
                    <dt className="text-xs text-muted-foreground">Nomor pesanan terakhir</dt>
                    <dd className="break-all text-xs font-medium tabular text-ink">{info.lastOrderId}</dd>
                  </div>
                ) : null}
              </>
            ) : (
              <div className="flex flex-col gap-1 border-t border-line pt-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-xs text-muted-foreground">Masa berlaku</dt>
                <dd className="text-sm font-semibold text-ink">Tanpa batas waktu</dd>
              </div>
            )}
          </dl>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Link
              href={primaryHref}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              <CreditCard className="size-4" aria-hidden="true" />
              {primaryLabel}
            </Link>
            {isPaid ? (
              <Link
                href="/pricing"
                className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-line bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:border-primary/50"
              >
                Bandingkan paket
              </Link>
            ) : null}
          </div>

          {authMode !== "supabase" ? (
            <p className="text-xs text-muted-foreground">
              Mode lokal menyimpan data di browser. Langganan berbayar tersedia setelah masuk dengan akun cloud.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}

export default function SettingsPage() {
  const { store, ready } = useStore();
  const { t } = useI18n();
  const [tab, setTab] = useState<SettingsTab>("profile");

  useEffect(() => {
    const queryTab = new URLSearchParams(window.location.search).get("tab");
    if (queryTab && TABS.some((item) => item.value === queryTab)) {
      // Tab awal dibaca dari query string setelah mount karena window tidak tersedia saat SSR.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTab(queryTab as SettingsTab);
    }
  }, []);

  if (!ready) return <PageSkeleton />;

  return (
    <div className="space-y-5">
      <PageHeader title="Pengaturan" description="Profil, kategori, preferensi, dan langganan aplikasi." />

      <div
        role="tablist"
        aria-label="Bagian pengaturan"
        className="flex gap-1 overflow-x-auto border-b border-line"
      >
        {TABS.map((item) => {
          const active = tab === item.value;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.value)}
              className={cn(
                "inline-flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 text-sm font-medium transition-colors",
                active
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-ink",
              )}
            >
              {t(item.label)}
              {item.value === "preferences" && store.profile.hide_balances ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : null}
            </button>
          );
        })}
      </div>

      <div role="tabpanel">
        {tab === "profile" ? <ProfileTab /> : null}
        {tab === "categories" ? <CategoriesTab /> : null}
        {tab === "reminders" ? <RemindersSettings /> : null}
        {tab === "preferences" ? <PreferencesTab /> : null}
        {tab === "subscription" ? <SubscriptionTab /> : null}
        {tab === "security" ? <SecurityTab /> : null}
        {tab === "integrations" ? <IntegrationsTab /> : null}
      </div>
    </div>
  );
}
