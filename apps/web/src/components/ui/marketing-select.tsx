import type { ReactNode } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface MarketingSelectOption {
  disabled?: boolean;
  label: ReactNode;
  value: string;
}

interface MarketingSelectProps {
  "aria-label"?: string;
  className?: string;
  contentClassName?: string;
  disabled?: boolean;
  id?: string;
  onValueChange: (value: string) => void;
  options: readonly MarketingSelectOption[];
  placeholder?: string;
  value: string;
}

/**
 * Shared Radix behavior with public-page tokens (44px height, 16px padding and caret inset,
 * 12px radius). Render the selected label from options so it is present in server HTML.
 */
export function MarketingSelect({
  "aria-label": ariaLabel,
  className,
  contentClassName,
  disabled,
  id,
  onValueChange,
  options,
  placeholder,
  value,
}: MarketingSelectProps) {
  const selectedLabel = options.find((option) => option.value === value)?.label;

  return (
    <Select disabled={disabled} onValueChange={onValueChange} value={value}>
      <SelectTrigger
        aria-label={ariaLabel}
        className={cn(
          "h-11 w-full min-w-0 rounded-xl border-input bg-background px-4 text-sm text-foreground shadow-none focus:ring-2 focus:ring-ring",
          className,
        )}
        id={id}
      >
        <span className="min-w-0 truncate text-left">{selectedLabel ?? placeholder ?? value}</span>
      </SelectTrigger>
      <SelectContent className={cn("rounded-xl", contentClassName)}>
        {options.map((option) => (
          <SelectItem disabled={option.disabled} key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
