import { cn } from "@/lib/utils";
import { CaretDownIcon } from "@phosphor-icons/react";
import { type ReactNode, useEffect, useRef, useState } from "react";

export interface DropdownOption<T extends string> {
  value: T;
  label: string;
  sublabel?: string;
  description?: string;
  disabled?: boolean;
  disabledReason?: string;
}

interface ToolbarDropdownButtonProps<T extends string> {
  icon: ReactNode;
  label: string;
  options: DropdownOption<T>[];
  onSelect: (value: T) => void;
  disabled?: boolean;
  loading?: boolean;
  loadingIcon?: ReactNode;
  loadingLabel?: string;
  title?: string;
  buttonClassName?: string;
  menuClassName?: string;
}

export function ToolbarDropdownButton<T extends string>({
  icon,
  label,
  options,
  onSelect,
  disabled = false,
  loading = false,
  loadingIcon,
  loadingLabel,
  title,
  buttonClassName,
  menuClassName,
}: ToolbarDropdownButtonProps<T>) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close on click outside
  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const isDisabled = disabled || loading;
  const displayLabel = loading && loadingLabel ? loadingLabel : label;
  const displayIcon = loading && loadingIcon ? loadingIcon : icon;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => !isDisabled && setOpen((prev) => !prev)}
        disabled={isDisabled}
        className={cn(
          `flex h-9 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
            isDisabled
              ? "cursor-not-allowed text-muted-foreground"
              : open
                ? "bg-background/95 text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)),0_1px_2px_hsl(var(--foreground)/0.08)]"
                : "text-foreground hover:bg-accent/85 hover:text-foreground"
          }`,
          buttonClassName,
        )}
        title={title}
      >
        {displayIcon}
        <span>{displayLabel}</span>
        {!loading && <CaretDownIcon className="h-3 w-3" />}
      </button>

      {open && (
        <div
          className={cn(
            "absolute bottom-full left-1/2 mb-3 flex w-72 -translate-x-1/2 flex-col rounded-[12px] border border-border/80 bg-popover/95 p-1 shadow-[0_18px_40px_hsl(var(--foreground)/0.18)] backdrop-blur-xl",
            menuClassName,
          )}
        >
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              disabled={opt.disabled}
              onClick={() => {
                if (!opt.disabled) {
                  setOpen(false);
                  onSelect(opt.value);
                }
              }}
              className={`block w-full rounded-[8px] px-3 py-1.5 text-left transition-colors ${
                opt.disabled ? "cursor-not-allowed opacity-50" : "hover:bg-accent/85"
              }`}
              title={opt.disabled ? opt.disabledReason : undefined}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-sm font-medium ${opt.disabled ? "text-muted-foreground" : "text-foreground"}`}
                >
                  {opt.label}
                </span>
                {opt.sublabel && (
                  <span className="text-xs text-muted-foreground">{opt.sublabel}</span>
                )}
              </div>
              {opt.description && (
                <p
                  className={`mt-0.5 text-xs ${opt.disabled ? "text-muted-foreground" : "text-muted-foreground"}`}
                >
                  {opt.description}
                </p>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
