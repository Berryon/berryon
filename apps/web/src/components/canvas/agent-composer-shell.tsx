import { ArrowUpIcon, CaretDownIcon, SquareIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { type ComponentPropsWithoutRef, forwardRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { cn } from "@/lib/utils";

export const AgentComposerShell = forwardRef<
  HTMLFieldSetElement,
  ComponentPropsWithoutRef<"fieldset"> & { agentSurface?: boolean }
>(function AgentComposerShell({ agentSurface = true, className, ...props }, ref) {
  return (
    <fieldset
      ref={ref}
      data-agent-composer-shell
      {...props}
      className={cn(
        "relative min-w-0 overflow-hidden rounded-[24px] border border-border bg-background/74 shadow-[inset_0_1px_0_hsl(var(--foreground)/0.04),0_18px_42px_hsl(var(--background)/0.46)] transition-colors focus-within:border-ring/80 focus-within:ring-1 focus-within:ring-ring/25",
        agentSurface && "chat-composer-agent-surface",
        className,
      )}
    />
  );
});

export function AgentComposerDropOverlay({ label }: { label: string }) {
  return (
    <div
      data-agent-reference-drop-overlay
      className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-[24px] border border-dashed border-ring bg-background/95 text-xs font-medium text-foreground shadow-xs backdrop-blur-xs"
    >
      <UploadSimpleIcon className="h-5 w-5 text-muted-foreground" />
      <span>{label}</span>
    </div>
  );
}

export function AgentComposerIconButton({
  label,
  children,
  ...props
}: Omit<ComponentPropsWithoutRef<"button">, "className"> & { label: string }) {
  return (
    <button
      type="button"
      {...props}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted/70 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-40"
      aria-label={label}
      title={label}
    >
      {children}
    </button>
  );
}

export function AgentComposerControls({ start, end }: { start?: ReactNode; end: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 px-3 pb-3 pt-1">
      <div className="flex min-w-0 items-center gap-1">{start}</div>
      <div className="ml-auto flex shrink-0 items-center justify-end gap-1.5">{end}</div>
    </div>
  );
}

export const AgentComposerChip = forwardRef<
  HTMLButtonElement,
  ComponentPropsWithoutRef<"button"> & { icon: ReactNode }
>(function AgentComposerChip({ icon, className, children, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      {...props}
      className={cn(
        "flex h-8 max-w-[132px] items-center gap-1.5 rounded-full bg-muted/70 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring",
        className,
      )}
    >
      {icon}
      <span className="truncate">{children}</span>
      <CaretDownIcon className="h-3 w-3 shrink-0 text-muted-foreground" />
    </button>
  );
});

export function AgentSendButton({
  working,
  submitting = false,
  disabled,
  stopDisabled = false,
  label,
  icon = <ArrowUpIcon className="relative z-1 h-5 w-5" weight="regular" />,
  onSend,
  onStop,
}: {
  working: boolean;
  submitting?: boolean;
  disabled: boolean;
  stopDisabled?: boolean;
  label?: string;
  icon?: ReactNode;
  onSend: () => void;
  onStop: () => void;
}) {
  const { t } = useTranslation("canvas");
  if (working)
    return (
      <button
        type="button"
        onClick={onStop}
        disabled={stopDisabled}
        title={label}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-40"
        aria-label={label ?? t("chat.stopGeneration")}
      >
        <SquareIcon className="h-4 w-4" weight="fill" />
      </button>
    );
  return (
    <button
      type="button"
      onClick={onSend}
      disabled={disabled}
      aria-busy={submitting || undefined}
      title={label}
      className="relative grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full bg-primary text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
      aria-label={label ?? t("chat.sendMessage")}
    >
      {submitting ? <BerryOrbit className="relative z-1 size-5" /> : icon}
    </button>
  );
}
