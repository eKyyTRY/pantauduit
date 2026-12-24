"use client";

import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSelectMenu } from "@/components/select-menu";

export interface ModernSelectOption<T extends string = string> {
  value: T;
  label: string;
}

export function ModernSelect<T extends string>({
  id,
  value,
  onChange,
  options,
  disabled,
  className,
  ariaLabel,
}: {
  id?: string;
  value: T;
  onChange: (next: T) => void;
  options: Array<ModernSelectOption<T>>;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  const { open, openMenu, close, triggerRef, menuRef, menuStyle } = useSelectMenu();
  const selected = options.find((item) => item.value === value);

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
        className={cn(
          "flex h-10 min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface-2 px-3 text-left text-sm text-ink transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0",
          open && "border-primary/60 ring-2 ring-primary/20",
          className,
        )}
      >
        <span className="min-w-0 flex-1 truncate">{selected?.label ?? ""}</span>
        <ChevronDown
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>

      {open
        ? createPortal(
            <ul
              ref={menuRef}
              role="listbox"
              aria-label={ariaLabel}
              style={menuStyle}
              className="fixed overflow-y-auto overscroll-contain touch-pan-y rounded-xl border border-line bg-surface p-1 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.75)] [scrollbar-width:thin]"
            >
              {options.map((item) => {
                const active = item.value === value;
                return (
                  <li key={item.value} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(item.value);
                        close();
                      }}
                      className={cn(
                        "flex min-h-11 w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors sm:min-h-0",
                        active ? "bg-primary/12 text-ink" : "text-ink hover:bg-surface-2",
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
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
