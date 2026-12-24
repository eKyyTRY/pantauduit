"use client";

import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { CURRENCY_OPTIONS, LANGUAGE_OPTIONS, type CountryOption } from "@/lib/validation";
import type { CurrencyCode, LanguageCode } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useSelectMenu } from "@/components/select-menu";

const triggerClass =
  "flex h-10 min-h-11 w-full items-center gap-2 rounded-xl border border-line bg-surface-2 px-2.5 text-left text-sm text-ink transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0";
const menuClass =
  "fixed overflow-y-auto overscroll-contain touch-pan-y rounded-xl border border-line bg-surface p-1 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.75)] [scrollbar-width:thin]";

export function CountrySelect({
  id,
  value,
  onChange,
  disabled,
  ariaLabel = "Pilih negara dan mata uang",
}: {
  id?: string;
  value: CurrencyCode;
  onChange: (next: CurrencyCode) => void;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const { open, openMenu, close, triggerRef, menuRef, menuStyle } = useSelectMenu();
  const selected = CURRENCY_OPTIONS.find((item) => item.code === value) ?? CURRENCY_OPTIONS[0];

  const choose = (item: CountryOption) => {
    onChange(item.code);
    close();
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => (open ? close() : openMenu())}
        className={cn(triggerClass, open && "border-primary/60 ring-2 ring-primary/20")}
      >
        <span className="text-base leading-none" aria-hidden="true">
          {selected.flag}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
          {selected.code} <span className="font-normal text-muted-foreground">({selected.shortLabel})</span>
        </span>
        <ChevronDown
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>

      {open
        ? createPortal(
            <ul ref={menuRef} role="listbox" aria-label={ariaLabel} style={menuStyle} className={menuClass}>
              {CURRENCY_OPTIONS.map((item) => {
                const active = item.code === value;
                return (
                  <li key={item.code} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onClick={() => choose(item)}
                      className={cn(
                        "flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm transition-colors sm:min-h-0",
                        active ? "bg-primary/12 text-ink" : "text-ink hover:bg-surface-2",
                      )}
                    >
                      <span className="w-5 shrink-0 text-center text-base leading-none" aria-hidden="true">
                        {item.flag}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        {item.code} <span className="text-muted-foreground">({item.shortLabel})</span>
                      </span>
                      {active ? <Check className="size-3.5 shrink-0 text-primary" aria-hidden="true" /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>,
            document.body,
          )
        : null}
    </>
  );
}

export function LanguageSelect({
  id,
  value,
  onChange,
  disabled,
}: {
  id?: string;
  value: LanguageCode;
  onChange: (next: LanguageCode) => void;
  disabled?: boolean;
}) {
  const { open, openMenu, close, triggerRef, menuRef, menuStyle } = useSelectMenu();
  const selected = LANGUAGE_OPTIONS.find((item) => item.code === value) ?? LANGUAGE_OPTIONS[0];

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Pilih bahasa"
        onClick={() => (open ? close() : openMenu())}
        className={cn(triggerClass, open && "border-primary/60 ring-2 ring-primary/20")}
      >
        <span className="text-base leading-none" aria-hidden="true">
          {selected.flag}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{selected.native}</span>
        <ChevronDown
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>

      {open
        ? createPortal(
            <ul ref={menuRef} role="listbox" aria-label="Pilih bahasa" style={menuStyle} className={menuClass}>
              {LANGUAGE_OPTIONS.map((item) => {
                const active = item.code === value;
                return (
                  <li key={item.code} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(item.code);
                        close();
                      }}
                      className={cn(
                        "flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm transition-colors sm:min-h-0",
                        active ? "bg-primary/12 text-ink" : "text-ink hover:bg-surface-2",
                      )}
                    >
                      <span className="w-5 shrink-0 text-center text-base leading-none" aria-hidden="true">
                        {item.flag}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{item.native}</span>
                      {active ? <Check className="size-3.5 shrink-0 text-primary" aria-hidden="true" /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>,
            document.body,
          )
        : null}
    </>
  );
}
