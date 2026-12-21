"use client";

import { useId, useMemo, useState } from "react";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Stock } from "@/lib/types";

const MAX_RESULTS = 50;

export function StockPicker({
  id,
  stocks,
  value,
  onChange,
  placeholder = "Cari kode atau nama saham",
  excludeSymbols,
  disabled,
}: {
  id?: string;
  stocks: Stock[];
  value: string;
  onChange: (symbol: string) => void;
  placeholder?: string;
  excludeSymbols?: string[];
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const listboxId = useId();

  const selected = stocks.find((stock) => stock.symbol === value);
  const excluded = useMemo(() => new Set(excludeSymbols ?? []), [excludeSymbols]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const result: Stock[] = [];
    for (const stock of stocks) {
      if (excluded.has(stock.symbol)) continue;
      if (
        keyword &&
        !stock.symbol.toLowerCase().includes(keyword) &&
        !stock.name.toLowerCase().includes(keyword)
      ) {
        continue;
      }
      result.push(stock);
      if (result.length >= MAX_RESULTS) break;
    }
    return result;
  }, [stocks, query, excluded]);

  const optionId = (symbol: string) => `${listboxId}-${symbol}`;

  const choose = (symbol: string) => {
    onChange(symbol);
    setOpen(false);
    setQuery("");
  };

  const moveActive = (offset: number) => {
    if (filtered.length === 0) return;
    const next = Math.min(Math.max(activeIndex + offset, 0), filtered.length - 1);
    setActiveIndex(next);
    requestAnimationFrame(() => {
      document.getElementById(optionId(filtered[next].symbol))?.scrollIntoView({ block: "nearest" });
    });
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveActive(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveActive(-1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const option = filtered[activeIndex];
      if (option) choose(option.symbol);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div>
      <button
        type="button"
        id={id}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className="field-base flex h-10 w-full items-center justify-between gap-2 text-left text-sm disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className={cn("min-w-0 truncate", selected ? "text-ink" : "text-muted-foreground")}>
          {selected ? `${selected.symbol} · ${selected.name}` : placeholder}
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>

      {open ? (
        <div className="mt-2 overflow-hidden rounded-xl border border-line bg-surface-2">
          <div className="relative border-b border-line p-2">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              autoFocus
              role="combobox"
              aria-label="Cari saham"
              aria-expanded
              aria-controls={listboxId}
              aria-autocomplete="list"
              aria-activedescendant={filtered[activeIndex] ? optionId(filtered[activeIndex].symbol) : undefined}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              className="h-10 rounded-lg border-line bg-surface pl-9 text-sm text-ink"
            />
          </div>
          {filtered.length === 0 ? (
            <p className="px-3 py-4 text-xs text-muted-foreground">
              Tidak ada saham yang cocok. Coba kode lain, misalnya BBCA.
            </p>
          ) : (
            <ul id={listboxId} role="listbox" aria-label="Hasil pencarian saham" className="max-h-56 overflow-y-auto p-1">
              {filtered.map((stock, index) => {
                const isSelected = stock.symbol === value;
                const isActive = index === activeIndex;
                return (
                  <li key={stock.symbol} role="presentation">
                    <button
                      type="button"
                      id={optionId(stock.symbol)}
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => choose(stock.symbol)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                        isActive ? "bg-surface text-ink" : "text-muted-foreground hover:bg-surface hover:text-ink",
                      )}
                    >
                      <span className="w-14 shrink-0 font-medium text-ink">{stock.symbol}</span>
                      <span className="min-w-0 flex-1 truncate">{stock.name}</span>
                      <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{stock.sector}</span>
                      {isSelected ? <Check className="size-4 shrink-0 text-primary" aria-hidden="true" /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="border-t border-line px-3 py-2 text-xs text-muted-foreground">
            {filtered.length >= MAX_RESULTS
              ? `Menampilkan ${MAX_RESULTS} hasil pertama. Perjelas pencarian untuk mempersempit.`
              : `${filtered.length} saham ditemukan`}
          </p>
        </div>
      ) : null}
    </div>
  );
}
