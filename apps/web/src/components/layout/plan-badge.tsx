import { cn } from "@/lib/utils";
import type { PlanTier } from "@repo/shared";

interface PlanBadgeProps {
  tier: PlanTier;
  className?: string;
  size?: "sm" | "md";
}

export function PlanBadge({ tier, className, size = "sm" }: PlanBadgeProps) {
  const paid = tier !== "free";
  const label = paid ? "pro" : "free";
  return (
    <span
      className={cn(
        "berryon-plan-badge",
        paid ? "berryon-plan-badge--paid" : "berryon-plan-badge--free",
        size === "md" ? "berryon-plan-badge--md" : "berryon-plan-badge--sm",
        className,
      )}
    >
      {paid ? <span className="berryon-plan-badge__mark">✦</span> : null}
      <span className="berryon-plan-badge__text">{label}</span>
    </span>
  );
}
