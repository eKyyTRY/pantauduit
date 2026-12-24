"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download, Share, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const media = window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone = Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return media || iosStandalone;
}

function isIosSafari(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

export function PwaInstallCard() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const initialSync = window.setTimeout(() => {
      setInstalled(isStandalone());
      setIos(isIosSafari());
    }, 0);

    const handlePrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
    };

    window.addEventListener("beforeinstallprompt", handlePrompt);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.clearTimeout(initialSync);
      window.removeEventListener("beforeinstallprompt", handlePrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const install = async () => {
    if (!promptEvent || installing) return;
    setInstalling(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") {
        toast.success("PantauDuit sedang dipasang di perangkat Anda.");
        setInstalled(true);
      }
      setPromptEvent(null);
    } catch {
      toast.error("Instalasi dibatalkan atau tidak tersedia.");
    } finally {
      setInstalling(false);
    }
  };

  return (
    <section className="card-panel space-y-4 p-4 sm:p-5" aria-label="Install aplikasi">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
          <Smartphone className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 space-y-1">
          <h2 className="text-sm font-semibold tracking-tight text-ink">Install aplikasi</h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Pasang PantauDuit sebagai aplikasi di perangkat Anda agar bisa dibuka cepat dari layar utama seperti
            aplikasi biasa.
          </p>
        </div>
      </div>

      {installed ? (
        <p className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2.5 text-xs font-medium text-primary">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          PantauDuit sudah terpasang di perangkat ini.
        </p>
      ) : promptEvent ? (
        <Button type="button" className="h-11 w-full rounded-xl sm:h-10 sm:w-auto" disabled={installing} onClick={() => void install()}>
          <Download className="size-4" aria-hidden="true" />
          {installing ? "Memproses..." : "Install aplikasi"}
        </Button>
      ) : ios ? (
        <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-2/50 p-3 text-xs text-muted-foreground">
          <Share className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <p>
            Di Safari, ketuk tombol <span className="font-medium text-ink">Bagikan</span> lalu pilih{" "}
            <span className="font-medium text-ink">Tambahkan ke Layar Utama</span>.
          </p>
        </div>
      ) : (
        <p className="rounded-xl border border-line bg-surface-2/50 p-3 text-xs text-muted-foreground">
          Buka menu browser lalu pilih <span className="font-medium text-ink">Install aplikasi</span> atau{" "}
          <span className="font-medium text-ink">Tambahkan ke layar utama</span>. Tombol install akan muncul otomatis
          bila browser mendukung.
        </p>
      )}
    </section>
  );
}
