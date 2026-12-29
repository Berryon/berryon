import { ArrowClockwise, SpinnerGap, X } from "@phosphor-icons/react";
import { forwardRef, type ReactNode } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { cn } from "@/lib/utils";

export const StudioAddMediaTile = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: ReactNode; label: string }
>(({ icon, label, className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    className={cn(
      "flex h-14 min-w-14 shrink-0 flex-col items-center justify-center gap-1 rounded-lg bg-white/[0.06] px-2 text-foreground/75 transition-colors hover:bg-white/[0.1] hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-white/[0.12]",
      className,
    )}
    {...props}
  >
    {icon}
    <span className="whitespace-nowrap text-[11px] leading-none tabular-nums">{label}</span>
  </button>
));
StudioAddMediaTile.displayName = "StudioAddMediaTile";

export function StudioMediaTile({
  previewUrl,
  icon,
  label,
  title,
  uploading,
  failed,
  errorMessage,
  isZh,
  removeLabel,
  onRemove,
  onRetry,
  ...data
}: {
  previewUrl?: string;
  icon?: ReactNode;
  label: string;
  title?: string;
  uploading: boolean;
  failed?: boolean;
  errorMessage?: string;
  isZh: boolean;
  removeLabel: string;
  onRemove: () => void;
  onRetry: () => void;
  "data-studio-ref-label"?: string;
  "data-studio-frame-filled"?: string;
}) {
  return (
    <div
      {...data}
      title={title}
      className={cn(
        "relative flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-white/[0.08]",
        failed && "ring-1 ring-destructive",
      )}
    >
      {previewUrl ? (
        <CdnImage src={previewUrl} alt={label} className="size-full rounded-lg object-cover" />
      ) : (
        <span className="mb-3.5 text-foreground/80">{icon}</span>
      )}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate rounded-b-lg bg-black/60 px-1 py-0.5 text-center text-[10.5px] leading-[13px] text-white tabular-nums">
        {label}
      </span>
      {uploading ? (
        <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/55">
          <SpinnerGap className="size-4 animate-spin text-white" />
        </span>
      ) : failed ? (
        <button
          type="button"
          data-studio-retry-media
          onClick={onRetry}
          title={errorMessage}
          className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-lg bg-black/75 text-white focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowClockwise className="size-4" />
          <span className="text-[11px] leading-none">{isZh ? "重试" : "Retry"}</span>
        </button>
      ) : null}
      <button
        type="button"
        onClick={onRemove}
        aria-label={removeLabel}
        className="absolute -right-1.5 -top-1.5 flex size-[18px] items-center justify-center rounded-full bg-[#2b2a33] text-white ring-1 ring-black/40 transition-colors hover:bg-[#44434e] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="size-2.5" weight="bold" />
      </button>
    </div>
  );
}
