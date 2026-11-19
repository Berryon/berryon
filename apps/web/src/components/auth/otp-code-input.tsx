import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { getOtpSlotValues, normalizeOtpCode } from "./otp-code";

interface OtpCodeInputProps {
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
  id: string;
  onChange: (value: string) => void;
  value: string;
}

export function OtpCodeInput({
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  autoFocus,
  disabled,
  id,
  onChange,
  value,
}: OtpCodeInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const normalizedValue = normalizeOtpCode(value);
  const slots = getOtpSlotValues(value);
  const activeIndex = Math.min(normalizedValue.length, slots.length - 1);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  return (
    <div className="relative mx-auto grid w-full max-w-[20rem] grid-cols-6 gap-2">
      <input
        ref={inputRef}
        id={id}
        name="otp"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        spellCheck={false}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        value={value}
        onChange={(event) => onChange(normalizeOtpCode(event.target.value))}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        disabled={disabled}
        required
        className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0 disabled:cursor-not-allowed"
      />
      {slots.map((slot, index) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: OTP slots have fixed positions.
          key={index}
          aria-hidden="true"
          className={cn(
            "flex aspect-square min-h-11 items-center justify-center rounded-lg border border-input bg-background text-lg font-semibold tabular-nums text-foreground transition-colors",
            slot && "border-foreground/30",
            isFocused &&
              !disabled &&
              index === activeIndex &&
              "border-ring ring-2 ring-ring/50 ring-offset-2 ring-offset-background",
            disabled && "opacity-50",
          )}
        >
          {slot}
        </div>
      ))}
    </div>
  );
}
