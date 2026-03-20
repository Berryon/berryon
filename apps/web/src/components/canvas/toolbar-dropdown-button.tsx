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
        className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
          isDisabled
            ? "cursor-not-allowed text-muted-foreground"
            : open
              ? "bg-muted text-foreground"
              : "text-foreground hover:bg-muted"
        }`}
        title={title}
      >
        {displayIcon}
        <span>{displayLabel}</span>
        {!loading && <CaretDownIcon className="h-3 w-3" />}
      </button>

      {open && (
        <div className="absolute bottom-full left-1/2 mb-2 w-56 -translate-x-1/2 overflow-hidden rounded-xl border border-white/10 bg-surface py-1 shadow-xl">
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
              className={`w-full px-3 py-2 text-left transition-colors ${
                opt.disabled ? "cursor-not-allowed opacity-50" : "hover:bg-muted"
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
