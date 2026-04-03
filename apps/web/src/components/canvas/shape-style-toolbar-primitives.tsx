import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { type ReactNode, forwardRef } from "react";
import type { TLDefaultColorThemeColor, TLDefaultDashStyle, TLDefaultFillStyle } from "tldraw";

type FillStyleValue = TLDefaultFillStyle;
type DashStyleValue = TLDefaultDashStyle;

interface ShapeStyleTriggerButtonProps extends React.ComponentPropsWithoutRef<"button"> {
  active: boolean;
  ariaLabel: string;
  children: ReactNode;
}

export const ShapeStyleTriggerButton = forwardRef<HTMLButtonElement, ShapeStyleTriggerButtonProps>(
  ({ active, ariaLabel, children, className, ...props }, ref) => {
    return (
      <button
        ref={ref}
        type="button"
        aria-label={ariaLabel}
        title={ariaLabel}
        className={cn(
          "flex h-9 min-w-9 items-center justify-center rounded-full border px-2.5 transition-colors",
          active
            ? "border-border/90 bg-background/95 text-foreground"
            : "border-transparent bg-background/[0.08] text-foreground hover:bg-accent/85",
          className,
        )}
        {...props}
      >
        {children}
      </button>
    );
  },
);

ShapeStyleTriggerButton.displayName = "ShapeStyleTriggerButton";

export function ColorSwatch({
  color,
  selected,
  onClick,
  label,
  compact = false,
}: {
  color: string;
  selected: boolean;
  onClick?: () => void;
  label?: string;
  compact?: boolean;
}) {
  const Tag = onClick ? "button" : "div";

  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        compact
          ? "flex h-5 w-5 items-center justify-center rounded-full ring-1 ring-border/70"
          : "flex h-8 w-8 items-center justify-center rounded-full border transition-all",
        !compact &&
          (selected
            ? "border-foreground/85 bg-background/70"
            : "border-border/50 hover:border-border/80"),
      )}
    >
      <span
        className={cn("rounded-full", compact ? "h-3 w-3" : "h-4 w-4")}
        style={{ backgroundColor: color }}
      />
    </Tag>
  );
}

export function FillPreview({
  fill,
  color,
  compact = false,
}: {
  fill: FillStyleValue;
  color: TLDefaultColorThemeColor;
  compact?: boolean;
}) {
  const fillStyle =
    fill === "none"
      ? { backgroundColor: "transparent", borderColor: color.pattern }
      : fill === "semi"
        ? { backgroundColor: color.semi }
        : fill === "solid"
          ? { backgroundColor: color.fill }
          : {
              backgroundColor: color.fill,
              backgroundImage: `repeating-linear-gradient(
                135deg,
                ${color.pattern} 0 2px,
                transparent 2px 6px
              )`,
            };

  return (
    <span
      className={cn(
        "block rounded-[4px] border",
        compact ? "h-4 w-4 ring-1 ring-border/60" : "h-4 w-4",
      )}
      style={fillStyle}
    />
  );
}

export function DashPreview({
  dash,
  stroke,
}: {
  dash: DashStyleValue;
  stroke: string;
}) {
  const dashedStroke =
    dash === "solid"
      ? undefined
      : dash === "dashed"
        ? "6 4"
        : dash === "dotted"
          ? "1 4"
          : "4 3 1 4";
  const path = dash === "draw" ? "M2 11 C8 7, 12 14, 20 10" : "M2 10.5 L20 10.5";

  return (
    <svg className="h-4 w-5" viewBox="0 0 22 18" fill="none" aria-hidden="true">
      <path
        d={path}
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={dashedStroke}
      />
    </svg>
  );
}

export function OpacityPreview({
  opacity,
  color,
  compact = false,
}: {
  opacity: number;
  color: string;
  compact?: boolean;
}) {
  return (
    <span
      className={cn(
        "relative block overflow-hidden rounded-[5px] border border-border/70",
        compact ? "h-4 w-4" : "h-4 w-4",
      )}
      style={{
        backgroundColor: "rgba(255,255,255,0.04)",
        backgroundImage: `linear-gradient(45deg, rgba(255,255,255,0.08) 25%, transparent 25%, transparent 75%, rgba(255,255,255,0.08) 75%),
          linear-gradient(45deg, rgba(255,255,255,0.08) 25%, transparent 25%, transparent 75%, rgba(255,255,255,0.08) 75%)`,
        backgroundPosition: "0 0, 4px 4px",
        backgroundSize: "8px 8px",
      }}
    >
      <span
        className="absolute inset-0"
        style={{
          backgroundColor: color,
          opacity,
        }}
      />
    </span>
  );
}

export function StyleOptionButton({
  active,
  title,
  onClick,
  children,
}: {
  active: boolean;
  title: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className={cn(
        "flex h-9 min-w-9 items-center justify-center rounded-[10px] border transition-colors",
        active
          ? "border-border/90 bg-accent/90 text-foreground"
          : "border-transparent text-foreground hover:bg-accent/70",
      )}
    >
      {children}
    </button>
  );
}

export function TooltipWrap({
  content,
  children,
}: {
  content: string;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="top" sideOffset={8}>
        {content}
      </TooltipContent>
    </Tooltip>
  );
}
