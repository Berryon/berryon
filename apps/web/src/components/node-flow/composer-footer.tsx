import { ArrowClockwiseIcon, ArrowUpIcon, SquareIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { BerryOrbit } from "@/components/common/berryon-loader";

export function ComposerFooter({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-w-0 flex-wrap items-center gap-2 px-3 pt-1 pb-2">
      {children}
    </div>
  );
}

const ICONS = {
  run: <ArrowUpIcon className="size-4.5" weight="bold" />,
  recover: <ArrowClockwiseIcon className="size-4.5" />,
  stop: <SquareIcon className="size-4" weight="fill" />,
};

export function ComposerSubmit({
  kind,
  label,
  price,
  disabled,
  busy = false,
  onClick,
  ...props
}: {
  kind: keyof typeof ICONS;
  label: string;
  price?: string | null;
  disabled: boolean;
  busy?: boolean;
  onClick: () => void;
} & Record<`data-${string}`, string | undefined>) {
  return (
    <span className="flex shrink-0 items-center gap-2">
      {price && (
        <span
          className="text-xs font-medium text-muted-foreground tabular-nums"
          data-composer-price
        >
          {price}
        </span>
      )}
      <button
        type="button"
        disabled={disabled}
        aria-busy={busy || undefined}
        aria-label={label}
        title={label}
        onClick={onClick}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
        {...props}
      >
        {busy ? <BerryOrbit className="size-5" /> : ICONS[kind]}
      </button>
    </span>
  );
}
