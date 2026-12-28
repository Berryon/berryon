import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function wrapExampleIndex(index: number, count: number): number {
  return count > 0 ? ((index % count) + count) % count : 0;
}

const ARROW_CLASS =
  "absolute top-1/2 z-30 flex size-9 -translate-y-1/2 items-center justify-center rounded-full border border-border/60 bg-background/80 text-foreground shadow-md transition-colors hover:bg-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";

export function ExamplePager({
  index,
  count,
  onIndexChange,
  previousLabel,
  nextLabel,
  showCount = true,
  className,
  children,
}: {
  index: number;
  count: number;
  onIndexChange: (index: number) => void;
  previousLabel: string;
  nextLabel: string;
  showCount?: boolean;
  className?: string;
  children: ReactNode;
}) {
  if (count < 2) return <div className={cn("relative", className)}>{children}</div>;

  return (
    <div data-example-pager className={cn("relative", className)}>
      {children}
      <button
        type="button"
        data-example-previous
        aria-label={previousLabel}
        onClick={() => onIndexChange(wrapExampleIndex(index - 1, count))}
        className={cn(ARROW_CLASS, "left-3")}
      >
        <CaretLeft aria-hidden={true} className="size-4" />
      </button>
      <button
        type="button"
        data-example-next
        aria-label={nextLabel}
        onClick={() => onIndexChange(wrapExampleIndex(index + 1, count))}
        className={cn(ARROW_CLASS, "right-3")}
      >
        <CaretRight aria-hidden={true} className="size-4" />
      </button>
      {showCount ? (
        <span
          aria-live="polite"
          data-example-count
          className="pointer-events-none absolute bottom-3 left-1/2 z-30 -translate-x-1/2 rounded-full border border-border/60 bg-background/80 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-foreground"
        >
          {index + 1} / {count}
        </span>
      ) : null}
    </div>
  );
}
