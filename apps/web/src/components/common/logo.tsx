import { cn } from "@/lib/utils";

interface LogoIconProps {
  className?: string;
  size?: "sm" | "md" | "lg";
}

const iconSizes = {
  sm: "h-7 w-7 text-xs rounded-md",
  md: "h-8 w-8 text-sm rounded-xl",
  lg: "h-10 w-10 text-sm rounded-2xl",
};

export function LogoIcon({ className, size = "sm" }: LogoIconProps) {
  return (
    <span
      className={cn(
        "grid place-items-center border border-border/80 bg-secondary/60 font-semibold text-foreground",
        iconSizes[size],
        className,
      )}
    >
      B
    </span>
  );
}

interface LogoTextProps {
  className?: string;
}

export function LogoText({ className }: LogoTextProps) {
  return (
    <span
      className={cn("text-sm font-semibold uppercase tracking-[0.18em] text-foreground", className)}
    >
      Berryon
    </span>
  );
}

interface LogoProps {
  className?: string;
  iconOnly?: boolean;
  textOnly?: boolean;
  size?: "sm" | "md" | "lg";
}

export function Logo({ className, iconOnly, textOnly, size = "sm" }: LogoProps) {
  if (textOnly) {
    return <LogoText className={className} />;
  }

  if (iconOnly) {
    return <LogoIcon className={className} size={size} />;
  }

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoIcon size={size} />
      <LogoText />
    </span>
  );
}
