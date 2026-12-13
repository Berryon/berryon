import { CaretDownIcon } from "@phosphor-icons/react";
import { type ReactNode, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { PendingActionLabel } from "./pending-action-label";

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
  const isDisabled = disabled || loading;
  const displayIcon = loading && loadingIcon ? loadingIcon : icon;

  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-busy={loading || undefined}
          disabled={isDisabled}
          className={cn(
            `flex h-9 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
              isDisabled
                ? "cursor-not-allowed text-muted-foreground"
                : open
                  ? "bg-background/95 text-foreground"
                  : "text-foreground hover:bg-accent/85 hover:text-foreground"
            }`,
            buttonClassName,
          )}
          title={title}
        >
          {displayIcon}
          {loadingLabel ? (
            <PendingActionLabel pending={loading} label={label} pendingLabel={loadingLabel} />
          ) : (
            <span>{label}</span>
          )}
          <CaretDownIcon className={cn("size-3", loading && "invisible")} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="top"
        align="center"
        sideOffset={12}
        className={cn(
          "z-260 w-72 rounded-[12px] border-border/80 bg-popover/95 p-1 backdrop-blur-md",
          menuClassName,
        )}
      >
        {options.map((opt) => (
          <DropdownMenuItem
            key={opt.value}
            disabled={opt.disabled}
            onSelect={() => onSelect(opt.value)}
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
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
