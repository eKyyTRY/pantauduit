"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

const HOURS = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, "0"));
const PRESETS = [
  { label: "Pagi", value: "06:00" },
  { label: "Siang", value: "12:00" },
  { label: "Sore", value: "15:00" },
  { label: "Malam", value: "20:00" },
];

function splitTime(value: string): { hour: string; minute: string } {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return { hour: "09", minute: "00" };
  return { hour: match[1], minute: match[2] };
}

export function TimePicker({
  id,
  value,
  onChange,
  ariaLabel,
}: {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  ariaLabel?: string;
}) {
  const { hour, minute } = splitTime(value);
  const [open, setOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const hourListRef = useRef<HTMLDivElement | null>(null);
  const minuteListRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === "undefined") return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(320, window.innerWidth - 16);
    const panelHeight = 440;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < panelHeight && spaceAbove > spaceBelow;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const top = openUp
      ? Math.max(8, rect.top - Math.min(panelHeight, spaceAbove) - 6)
      : rect.bottom + 6;
    const maxHeight = Math.max(240, Math.min(panelHeight, openUp ? spaceAbove : spaceBelow));
    setPanelStyle({ position: "fixed", top, left, width, maxHeight, zIndex: 95 });
  }, []);

  const openPanel = () => {
    updatePosition();
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Hentikan Escape agar hanya panel jam yang tertutup, bukan dialog pengingat induknya.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    };
    const onScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return;
      updatePosition();
    };
    const onResize = () => updatePosition();
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("touchstart", onPointer);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("touchstart", onPointer);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      for (const list of [hourListRef.current, minuteListRef.current]) {
        if (!list) continue;
        const active = list.querySelector<HTMLElement>('[data-selected="true"]');
        if (!active) continue;
        list.scrollTop = Math.max(0, active.offsetTop - list.clientHeight / 2 + active.clientHeight / 2);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const setTime = (nextHour: string, nextMinute: string) => {
    onChange(`${nextHour}:${nextMinute}`);
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel ?? "Pilih jam pengingat"}
        onClick={() => (open ? setOpen(false) : openPanel())}
        className={cn(
          "flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface-2 px-3 text-left transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
          open && "border-primary/60 ring-2 ring-primary/20",
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
            <Clock className="size-3.5" aria-hidden="true" />
          </span>
          <span className="tabular text-base font-semibold tracking-tight text-ink">{hour}:{minute}</span>
          <span className="text-xs font-medium text-muted-foreground">WIB</span>
        </span>
        <ChevronDown
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>

      {open
        ? createPortal(
            <div
              ref={panelRef}
              role="dialog"
              aria-label="Pilih jam pengingat"
              style={panelStyle}
              className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_24px_60px_-16px_rgba(0,0,0,0.8)]"
            >
              <div className="border-b border-line bg-surface-2/60 px-3.5 py-3">
                <p className="text-xs font-medium text-muted-foreground">Jam pengingat</p>
                <p className="tabular mt-0.5 text-2xl font-bold leading-none tracking-tight text-ink">
                  {hour}:{minute}
                  <span className="ml-1.5 text-xs font-medium text-muted-foreground">WIB</span>
                </p>
                <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                  {PRESETS.map((preset) => {
                    const active = value === preset.value;
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => onChange(preset.value)}
                        className={cn(
                          "rounded-lg border px-1.5 py-1.5 text-center text-xs font-medium transition-colors",
                          active
                            ? "border-primary/50 bg-primary/15 text-primary"
                            : "border-line bg-surface text-muted-foreground hover:border-primary/40 hover:text-ink",
                        )}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid min-h-0 flex-1 grid-cols-2 gap-px bg-line">
                <div className="flex min-h-0 flex-col bg-surface">
                  <p className="border-b border-line px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Jam
                  </p>
                  <div
                    ref={hourListRef}
                    role="listbox"
                    aria-label="Jam"
                    className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5 [scrollbar-width:thin]"
                  >
                    {HOURS.map((item) => {
                      const active = item === hour;
                      return (
                        <button
                          key={item}
                          type="button"
                          role="option"
                          aria-selected={active}
                          data-selected={active}
                          onClick={() => setTime(item, minute)}
                          className={cn(
                            "tabular flex h-10 w-full items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors",
                            active
                              ? "bg-primary/15 text-primary"
                              : "text-ink hover:bg-surface-2",
                          )}
                        >
                          {item}
                          {active ? <Check className="size-3.5" aria-hidden="true" /> : null}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex min-h-0 flex-col bg-surface">
                  <p className="border-b border-line px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Menit
                  </p>
                  <div
                    ref={minuteListRef}
                    role="listbox"
                    aria-label="Menit"
                    className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5 [scrollbar-width:thin]"
                  >
                    {MINUTES.map((item) => {
                      const active = item === minute;
                      return (
                        <button
                          key={item}
                          type="button"
                          role="option"
                          aria-selected={active}
                          data-selected={active}
                          onClick={() => setTime(hour, item)}
                          className={cn(
                            "tabular flex h-10 w-full items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors",
                            active
                              ? "bg-primary/15 text-primary"
                              : "text-ink hover:bg-surface-2",
                          )}
                        >
                          {item}
                          {active ? <Check className="size-3.5" aria-hidden="true" /> : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="border-t border-line p-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-10 w-full items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  Selesai
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
