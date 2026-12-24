"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import {
  CURRENCY_OPTIONS,
  countryByCurrency,
  findCountryByPhone,
  formatPhoneNational,
  phoneDigits,
  phoneMaxNationalDigits,
  type CountryOption,
} from "@/lib/validation";
import type { CurrencyCode } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useSelectMenu } from "@/components/select-menu";

function extractNational(value: string, country: CountryOption): string {
  const digits = phoneDigits(value);
  if (!digits) return "";
  const dial = phoneDigits(country.dialCode);
  const national = digits.startsWith(dial) ? digits.slice(dial.length) : digits;
  return national.slice(0, phoneMaxNationalDigits(country));
}

export function PhoneInput({
  id,
  value,
  onChange,
  defaultCurrency = "IDR",
  placeholder,
  autoComplete = "tel",
  className,
}: {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  defaultCurrency?: CurrencyCode;
  placeholder?: string;
  autoComplete?: string;
  className?: string;
}) {
  const { open, openMenu, close, triggerRef, menuRef, menuStyle } = useSelectMenu({ minWidth: 220 });
  const [selectedCode, setSelectedCode] = useState<CurrencyCode | null>(null);
  const fallback = countryByCurrency(defaultCurrency);
  const detected = findCountryByPhone(value);
  const country = detected ?? (selectedCode ? countryByCurrency(selectedCode) : fallback);
  const national = extractNational(value, country);

  const updateNational = (nextCountry: CountryOption, rawDigits: string) => {
    let digits = rawDigits;
    if ((nextCountry.iso === "ID" || nextCountry.iso === "MY" || nextCountry.iso === "SG") && digits.startsWith("0")) {
      digits = digits.replace(/^0+/, "");
    }
    const dial = phoneDigits(nextCountry.dialCode);
    if (digits.startsWith(dial) && digits.length > phoneMaxNationalDigits(nextCountry)) {
      digits = digits.slice(dial.length);
    }
    digits = digits.slice(0, phoneMaxNationalDigits(nextCountry));
    if (!digits) {
      onChange("");
      return;
    }
    onChange(`${nextCountry.dialCode} ${formatPhoneNational(digits, nextCountry.iso)}`);
  };

  const chooseCountry = (next: CountryOption) => {
    setSelectedCode(next.code);
    close();
    if (national) {
      const nextNational = national.slice(0, phoneMaxNationalDigits(next));
      onChange(nextNational ? `${next.dialCode} ${formatPhoneNational(nextNational, next.iso)}` : "");
      return;
    }
    onChange("");
  };

  return (
    <div className={cn("relative", className)}>
      <div
        className={cn(
          "flex h-12 w-full items-stretch overflow-hidden rounded-xl border border-line bg-surface-2 transition-colors focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/20 sm:h-10",
          open && "border-primary/60 ring-2 ring-primary/20",
        )}
      >
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={`Kode negara ${country.dialCode}`}
          onClick={() => (open ? close() : openMenu())}
          className="flex shrink-0 items-center gap-1.5 border-r border-line bg-surface px-2 text-sm font-medium text-ink transition-colors hover:bg-surface-2"
        >
          <span className="text-base leading-none" aria-hidden="true">
            {country.countryFlag ?? country.flag}
          </span>
          <span className="tabular text-xs">{country.dialCode}</span>
          <ChevronDown
            className={cn("size-3 text-muted-foreground transition-transform", open && "rotate-180")}
            aria-hidden="true"
          />
        </button>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete={autoComplete}
          value={formatPhoneNational(national, country.iso)}
          onChange={(event) => updateNational(country, phoneDigits(event.target.value))}
          placeholder={placeholder ?? (country.iso === "ID" ? "812-3456-7890" : "123-456-7890")}
          className="min-w-0 flex-1 bg-transparent px-2.5 text-sm text-ink outline-none placeholder:text-muted-foreground/70"
        />
      </div>

      {open
        ? createPortal(
            <ul
              ref={menuRef}
              role="listbox"
              aria-label="Pilih kode negara"
              style={menuStyle}
              className="fixed overflow-y-auto overscroll-contain touch-pan-y rounded-xl border border-line bg-surface p-1 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.75)] [scrollbar-width:thin]"
            >
              {CURRENCY_OPTIONS.map((item) => {
                const active = item.iso === country.iso;
                return (
                  <li key={item.iso} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onClick={() => chooseCountry(item)}
                      className={cn(
                        "flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm transition-colors sm:min-h-0",
                        active ? "bg-primary/12 text-ink" : "text-ink hover:bg-surface-2",
                      )}
                    >
                      <span className="w-5 shrink-0 text-center text-base leading-none" aria-hidden="true">
                        {item.countryFlag ?? item.flag}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{item.country}</span>
                      <span className="tabular shrink-0 text-xs text-muted-foreground">{item.dialCode}</span>
                      {active ? <Check className="size-3.5 shrink-0 text-primary" aria-hidden="true" /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>,
            document.body,
          )
        : null}
    </div>
  );
}
