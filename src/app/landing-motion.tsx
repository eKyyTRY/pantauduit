"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { LogoMark } from "@/components/logo";
import { formatNumber, formatPercent, formatRupiah } from "@/lib/format";
import { REGISTRATION_ENABLED } from "@/lib/auth-flags";
import { useStore } from "@/lib/store";

const NAV_LINKS = [
  { id: "manfaat", label: "Manfaat" },
  { id: "fitur", label: "Fitur" },
  { id: "telegram", label: "Telegram" },
  { id: "faq", label: "FAQ" },
  { id: "kontak", label: "Kontak" },
] as const;

type CountFormat = "rupiah" | "percent" | "number";

function formatLandingValue(value: number, format: string | undefined): string {
  if (format === "rupiah") return formatRupiah(value);
  if (format === "percent") return formatPercent(value);
  return formatNumber(value);
}

export function LandingNav() {
  const pathname = usePathname();
  const isPricing = pathname === "/pricing";
  const { session, authReady } = useStore();
  const loggedIn = authReady && Boolean(session);
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string>("beranda");
  const [progress, setProgress] = useState(0);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let frame = 0;

    function update() {
      frame = 0;
      setScrolled(window.scrollY > 16);
      const limit = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(limit > 0 ? Math.min(1, Math.max(0, window.scrollY / limit)) : 0);

      if (isPricing) {
        setActive("harga");
        return;
      }

      let current = "beranda";
      for (const link of NAV_LINKS) {
        const section = document.getElementById(link.id);
        if (section && section.getBoundingClientRect().top <= 170) current = link.id;
      }
      setActive(current);
    }

    function onScroll() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [isPricing]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <header
      className={`landing-nav${scrolled ? " is-scrolled" : ""}`}
      data-open={open}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <span
        className="landing-nav-progress"
        style={{ transform: `scaleX(${progress})` }}
        aria-hidden="true"
      />
      <div className="landing-nav-inner">
        <Link
          href={isPricing ? "/" : "#beranda"}
          className="landing-brand"
          aria-label="PantauDuit, kembali ke beranda"
          onClick={() => setOpen(false)}
        >
          <LogoMark className="size-9" shine />
          <span className="text-lg font-extrabold tracking-tight">
            Pantau<span className="text-primary">Duit</span>
          </span>
        </Link>

        <nav id="landing-nav" className="landing-nav-links" aria-label="Navigasi utama">
          {NAV_LINKS.map((link) => {
            const href = isPricing ? (link.id === "faq" ? "#faq" : `/#${link.id}`) : `#${link.id}`;
            const isActive = !isPricing && active === link.id;
            return (
              <a
                key={link.id}
                href={href}
                className={isActive ? "is-active" : undefined}
                aria-current={isActive ? "location" : undefined}
                onClick={() => setOpen(false)}
              >
                {link.label}
              </a>
            );
          })}
          <Link
            href="/pricing"
            className={isPricing ? "is-active" : undefined}
            aria-current={isPricing ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            Harga
          </Link>
          {loggedIn ? (
            <>
              <Link href="/dashboard" className="landing-mobile-link" onClick={() => setOpen(false)}>
                Dashboard
              </Link>
              <Link href="/settings?tab=subscription" className="landing-mobile-cta" onClick={() => setOpen(false)}>
                Kelola langganan
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </>
          ) : REGISTRATION_ENABLED ? (
            <>
              <Link href="/login" className="landing-mobile-link" onClick={() => setOpen(false)}>
                Masuk
              </Link>
              <Link href="/register" className="landing-mobile-cta" onClick={() => setOpen(false)}>
                Daftar gratis
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </>
          ) : (
            <Link href="/login" className="landing-mobile-cta" onClick={() => setOpen(false)}>
              Masuk
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          )}
        </nav>

        <div className="landing-nav-actions">
          {loggedIn ? (
            <>
              <Link href="/dashboard" className="landing-login">
                Dashboard
              </Link>
              <Link href="/settings?tab=subscription" className="landing-cta">
                Kelola langganan
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </>
          ) : REGISTRATION_ENABLED ? (
            <>
              <Link href="/login" className="landing-login">
                Masuk
              </Link>
              <Link href="/register" className="landing-cta">
                Daftar gratis
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </>
          ) : (
            <Link href="/login" className="landing-cta">
              Masuk
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          )}
        </div>

        <button
          ref={toggleRef}
          type="button"
          className="landing-nav-toggle"
          aria-label={open ? "Tutup menu" : "Buka menu"}
          aria-expanded={open}
          aria-controls="landing-nav"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
        </button>
      </div>
    </header>
  );
}

export function LandingMain({ children }: { children: ReactNode }) {
  const main = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const root = main.current;
    if (!root) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches || !("IntersectionObserver" in window)) return;

    const blocks = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    const counters = Array.from(root.querySelectorAll<HTMLElement>("[data-count]"));
    const frames = new Set<number>();

    function animateCount(el: HTMLElement) {
      const value = Number(el.dataset.value ?? 0);
      const format = el.dataset.format;
      const start = performance.now();
      let lastFrame = start;

      function schedule() {
        const id = requestAnimationFrame((now) => {
          frames.delete(id);
          update(now);
        });
        frames.add(id);
      }

      function update(now: number) {
        const progress = Math.min(1, (now - start) / 900);
        if (progress < 1 && now - lastFrame < 1000 / 30) return schedule();
        lastFrame = now;
        const eased = 1 - (1 - progress) ** 3;
        const label = formatLandingValue(value * eased, format);
        if (el.textContent !== label) el.textContent = label;
        if (progress < 1) schedule();
      }

      schedule();
    }

    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          revealObserver.unobserve(el);
          delete el.dataset.pending;
          const delay = Math.min(Number(el.dataset.reveal) || 0, 8) * 70;
          el.style.animationDelay = `${delay}ms`;
          el.dataset.shown = "";
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );

    const countObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          countObserver.unobserve(entry.target);
          animateCount(entry.target as HTMLElement);
        }
      },
      { threshold: 0.4 },
    );

    blocks.forEach((el) => {
      el.dataset.pending = "";
      revealObserver.observe(el);
    });

    counters.forEach((el) => {
      el.textContent = formatLandingValue(0, el.dataset.format);
      countObserver.observe(el);
    });

    function stop() {
      revealObserver.disconnect();
      countObserver.disconnect();
      frames.forEach((id) => cancelAnimationFrame(id));
      frames.clear();
      blocks.forEach((el) => {
        delete el.dataset.pending;
        delete el.dataset.shown;
        el.style.removeProperty("animation-delay");
      });
      counters.forEach((el) => {
        el.textContent = formatLandingValue(Number(el.dataset.value ?? 0), el.dataset.format);
      });
    }

    reduced.addEventListener("change", stop, { once: true });
    return () => {
      reduced.removeEventListener("change", stop);
      stop();
    };
  }, []);

  return (
    <main ref={main} className="landing-main">
      {children}
    </main>
  );
}

export function CountNumber({
  value,
  format = "number",
  className,
}: {
  value: number;
  format?: CountFormat;
  className?: string;
}) {
  const label = formatLandingValue(value, format);
  return (
    <span className={className}>
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" data-count data-value={value} data-format={format}>
        {label}
      </span>
    </span>
  );
}

export function HeroScene({ children, className }: { children: ReactNode; className?: string }) {
  const scene = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scene.current;
    if (!el) return;
    const node: HTMLDivElement = el;
    const fine = window.matchMedia("(pointer: fine)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let targetX = 0;
    let targetY = 0;
    let x = 0;
    let y = 0;

    function apply() {
      frame = 0;
      x += (targetX - x) * 0.14;
      y += (targetY - y) * 0.14;
      node.style.setProperty("--ry", `${(x * 7).toFixed(2)}deg`);
      node.style.setProperty("--rx", `${(-y * 5).toFixed(2)}deg`);
      if (Math.abs(targetX - x) > 0.002 || Math.abs(targetY - y) > 0.002) {
        frame = requestAnimationFrame(apply);
      }
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(apply);
    }

    function onMove(event: PointerEvent) {
      if (!fine.matches || reduced.matches) return;
      const rect = node.getBoundingClientRect();
      targetX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      targetY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
      schedule();
    }

    function onLeave() {
      targetX = 0;
      targetY = 0;
      schedule();
    }

    node.addEventListener("pointermove", onMove);
    node.addEventListener("pointerleave", onLeave);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div ref={scene} className={`hero-scene${className ? ` ${className}` : ""}`}>
      {children}
    </div>
  );
}

export function HeroEnter({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const style = { "--enter-delay": `${delay}ms` } as CSSProperties;
  return (
    <div className={`hero-enter${className ? ` ${className}` : ""}`} style={style}>
      {children}
    </div>
  );
}
