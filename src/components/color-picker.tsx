"use client";

import { Pipette } from "lucide-react";
import { COLOR_PRESETS, isValidHexColor } from "@/lib/validation";
import { cn } from "@/lib/utils";

export function ColorPicker({
  id,
  value,
  onChange,
  presets = COLOR_PRESETS,
  ariaLabel = "Pilih warna",
}: {
  id?: string;
  value: string;
  onChange: (color: string) => void;
  presets?: readonly string[];
  ariaLabel?: string;
}) {
  const current = isValidHexColor(value) ? value.toUpperCase() : COLOR_PRESETS[0];

  return (
    <div id={id} className="space-y-2.5" role="group" aria-label={ariaLabel}>
      <div className="flex flex-wrap gap-2">
        {presets.map((swatch) => {
          const active = current === swatch.toUpperCase();
          return (
            <button
              key={swatch}
              type="button"
              aria-label={`Warna ${swatch}`}
              aria-pressed={active}
              title={swatch}
              onClick={() => onChange(swatch.toUpperCase())}
              className={cn(
                "flex size-11 items-center justify-center rounded-full border-2 transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:size-8",
                active ? "scale-110 border-ink" : "border-transparent hover:scale-105",
              )}
              style={{ backgroundColor: swatch }}
            >
              {active ? (
                <span className="size-2 rounded-full bg-white/90 shadow-sm" aria-hidden="true" />
              ) : null}
            </button>
          );
        })}
      </div>
      <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-ink sm:min-h-0">
        <span
          className="relative flex size-4 shrink-0 items-center justify-center rounded-full border border-white/30"
          style={{ backgroundColor: current }}
        >
          <input
            type="color"
            value={current}
            onChange={(event) => onChange(event.target.value.toUpperCase())}
            aria-label="Pilih warna lain"
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </span>
        <Pipette className="size-3.5" aria-hidden="true" />
        <span>Warna lain</span>
        <span className="font-mono text-xs font-semibold text-ink">{current}</span>
      </label>
    </div>
  );
}
