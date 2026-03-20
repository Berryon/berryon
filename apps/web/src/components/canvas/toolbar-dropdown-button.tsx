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
                ? "bg-[#3a3a41] text-foreground"
                : "text-foreground hover:bg-white/5"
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
            "absolute bottom-full left-1/2 mb-3 flex w-72 -translate-x-1/2 flex-col rounded-[14px] border border-white/10 bg-[rgba(28,28,30,0.96)] p-1.5 shadow-[0_18px_40px_rgba(0,0,0,0.5)] backdrop-blur-xl",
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
              className={`block w-full rounded-[8px] px-3 py-2 text-left transition-colors ${
                opt.disabled ? "cursor-not-allowed opacity-50" : "hover:bg-[#2a2a2f]"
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
