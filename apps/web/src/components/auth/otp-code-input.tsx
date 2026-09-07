import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { getOtpSlotValues, normalizeOtpCode } from "./otp-code";

interface OtpCodeInputProps {
  ariaLabel: string;
  autoFocus?: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
  value: string;
}

export function OtpCodeInput({
  ariaLabel,
  autoFocus,
  disabled,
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
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label={ariaLabel}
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
