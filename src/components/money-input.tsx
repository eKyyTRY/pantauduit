"use client";

import { useLayoutEffect, useRef } from "react";
import { Input } from "@/components/ui/input";
import { formatMoneyInputWithCaret } from "@/lib/format";

export function MoneyInput({
  value,
  onValueChange,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  value: string;
  onValueChange: (value: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const caretRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (caretRef.current === null || !input) return;
    input.setSelectionRange(caretRef.current, caretRef.current);
    caretRef.current = null;
  });

  return (
    <Input
      ref={inputRef}
      {...props}
      inputMode={props.inputMode ?? "decimal"}
      value={value}
      onChange={(event) => {
        const input = event.target;
        const { value: next, caret } = formatMoneyInputWithCaret(
          input.value,
          input.selectionStart ?? input.value.length,
        );
        if (next === value) {
          input.value = next;
          input.setSelectionRange(caret, caret);
          return;
        }
        caretRef.current = caret;
        onValueChange(next);
      }}
    />
  );
}
