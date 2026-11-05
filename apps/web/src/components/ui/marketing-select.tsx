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
 * The single select control for public and marketing surfaces.
 *
 * Built on the shared Radix Select primitives so keyboard handling, focus behavior and
 * the popup stay identical to the app, while public pages get one pinned token set:
 * 44px height, 16px horizontal padding, 12px radius. The trigger label is rendered from
 * `options` instead of `SelectValue` so the selected text is present in server-rendered
 * HTML, and the caret keeps a full 16px inset instead of the browser-native select chrome.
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
