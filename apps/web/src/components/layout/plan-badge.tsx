import type { PlanTier } from "@repo/shared";
import { cn } from "@/lib/utils";

interface PlanBadgeProps {
  tier: PlanTier;
  className?: string;
  size?: "sm" | "md";
}

export function PlanBadge({ tier, className, size = "sm" }: PlanBadgeProps) {
  const variant = tier === "free" ? "free" : tier === "starter" ? "starter" : "pro";
  return (
    <span
      className={cn(
        "berryon-plan-badge",
        `berryon-plan-badge--${variant}`,
        size === "md" ? "berryon-plan-badge--md" : "berryon-plan-badge--sm",
        className,
      )}
    >
      {variant === "pro" ? <span className="berryon-plan-badge__mark">✦</span> : null}
      <span className="berryon-plan-badge__text">{variant}</span>
    </span>
  );
}
