import { cn } from "@/lib/utils";

interface LogoIconProps {
  className?: string;
  size?: "sm" | "md" | "lg";
}

const iconSizes = {
  sm: "h-7 w-7",
  md: "h-8 w-8",
  lg: "h-10 w-10",
};

export function LogoIcon({ className, size = "sm" }: LogoIconProps) {
  return (
    <img
      src="/assets/logo.png"
      alt="Berryon"
      className={cn("shrink-0 object-contain", iconSizes[size], className)}
      draggable={false}
    />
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
