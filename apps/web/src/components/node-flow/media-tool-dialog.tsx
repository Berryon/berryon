import type { ComponentProps, KeyboardEventHandler, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { SectionLabel } from "@/components/canvas/settings-panel";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useNodeFlowDialogReturnFocus } from "./dialog-return-focus";
import { balancedColumns } from "./option-columns";

export interface MediaToolSubmit {
  label: string;
  price?: string | null;
  disabled: boolean;
  onSubmit: () => void;
}

export function MediaToolDialog({
  nodeId,
  title,
  preview,
  children,
  error,
  errorAction,
  submit,
  busy = false,
  closable = true,
  onClose,
  onKeyDown,
  dialogProps,
  returnFocusTo,
}: {
  nodeId: string;
  title: string;
  preview: ReactNode;
  children?: ReactNode;
  error?: ReactNode;
  errorAction?: { label: string; onSelect: () => void } | null;
  submit?: MediaToolSubmit | null;
  busy?: boolean;
  closable?: boolean;
  onClose: () => void;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
  dialogProps?: Record<`data-${string}`, string>;
  returnFocusTo?: () => HTMLElement | null;
}) {
  const { t } = useTranslation("nodeFlow");
  const returnFocus = useNodeFlowDialogReturnFocus(true, nodeId);
  return (
    <Dialog open onOpenChange={(open) => !open && closable && onClose()}>
      <DialogContent
        className="flex max-h-[min(92dvh,720px)] outline-hidden w-[min(calc(100vw-24px),880px)] max-w-none flex-col gap-0 overflow-hidden p-0"
        closeLabel={t("close")}
        hideCloseButton={!closable}
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const dialog = event.currentTarget as HTMLElement;
          (dialog.querySelector<HTMLElement>("textarea:not(:disabled)") ?? dialog).focus({
            preventScroll: true,
          });
        }}
        onCloseAutoFocus={(event) => {
          const target = returnFocusTo?.();
          if (!target) return returnFocus(event);
          event.preventDefault();
          target.focus({ preventScroll: true });
        }}
        onKeyDown={onKeyDown}
        {...dialogProps}
      >
        <DialogTitle className="shrink-0 border-b border-border/80 px-4 py-4 text-sm font-semibold">
          {title}
        </DialogTitle>
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          <div className="grid min-h-40 min-w-0 flex-1 place-items-center max-sm:flex-none max-sm:p-3 overflow-hidden bg-muted/40 p-4 sm:min-h-[440px]">
            {preview}
          </div>
          <div className="flex min-h-0 shrink-0 flex-col border-border/80 max-sm:flex-1 max-sm:border-t sm:w-[300px] sm:border-l">
            {children && (
              <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto overscroll-contain p-4">
                {children}
              </div>
            )}
            {(error || submit) && (
              <div className="mt-auto grid shrink-0 gap-3 border-t border-border/80 p-4">
                {error && (
                  <div role="alert" className="flex items-center gap-2 text-xs text-destructive">
                    <span className="min-w-0 flex-1 break-words">{error}</span>
                    {errorAction && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 shrink-0 px-2.5 text-xs text-foreground"
                        disabled={busy}
                        onClick={errorAction.onSelect}
                      >
                        {errorAction.label}
                      </Button>
                    )}
                  </div>
                )}
                {submit && (
                  <Button
                    type="button"
                    className="h-9 w-full gap-2 rounded-full text-xs font-semibold"
                    disabled={submit.disabled || busy}
                    aria-busy={busy}
                    onClick={submit.onSubmit}
                  >
                    {busy && <BerryOrbit className="size-4" />}
                    <span>{submit.label}</span>
                    {submit.price && (
                      <span className="font-medium tabular-nums" aria-live="polite">
                        {submit.price}
                      </span>
                    )}
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ToolField({
  label,
  htmlFor,
  aside,
  children,
}: {
  label: string;
  htmlFor?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0">
      <div className="flex items-baseline justify-between gap-2">
        <SectionLabel>
          {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span>{label}</span>}
        </SectionLabel>
        {aside && <span className="text-[11px] text-muted-foreground tabular-nums">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

export function ToolChoices<T extends string | number>({
  options,
  value,
  onChange,
  max = 3,
  disabled = false,
}: {
  options: readonly {
    value: T;
    label: string;
    icon?: ReactNode;
    disabled?: boolean;
    title?: string;
  }[];
  value: T | undefined;
  onChange: (value: T) => void;
  max?: number;
  disabled?: boolean;
}) {
  const columns = balancedColumns(options.length, max);
  return (
    <div
      className="grid gap-1.5"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          disabled={disabled || option.disabled}
          title={option.title}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            "flex min-h-8 min-w-0 flex-col items-center justify-center gap-1 rounded-[7px] border px-1.5 py-1.5 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40",
            option.value === value
              ? "border-foreground/50 bg-accent text-foreground"
              : "border-border/80 bg-background/80 text-muted-foreground hover:border-border hover:bg-accent/85 hover:text-foreground",
          )}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  );
}

const TRACK_CLASS =
  "appearance-none rounded-full outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-background [&::-moz-range-thumb]:bg-foreground [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-background [&::-webkit-slider-thumb]:bg-foreground";

export function ToolRange({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  format = (next) => `${next}%`,
  track,
  ...props
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
  track?: string;
} & Omit<ComponentProps<"input">, "value" | "onChange" | "min" | "max" | "step" | "type">) {
  return (
    <label className="grid gap-2 text-xs">
      <span className="flex items-baseline justify-between gap-2">
        <span className="font-medium text-foreground">{label}</span>
        <span className="text-muted-foreground tabular-nums">{format(value)}</span>
      </span>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={format(value)}
        className={cn(
          "h-1.5 w-full min-w-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
          track ? TRACK_CLASS : "accent-foreground",
        )}
        style={track ? { background: track } : undefined}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        {...props}
      />
    </label>
  );
}

export const toolTextareaClass =
  "min-h-24 resize-none rounded-[10px] border-transparent bg-muted/60 px-3 py-2.5 text-sm shadow-[inset_0_0_0_1px_hsl(var(--border)/0.7)] focus-visible:ring-1 focus-visible:ring-offset-0";
