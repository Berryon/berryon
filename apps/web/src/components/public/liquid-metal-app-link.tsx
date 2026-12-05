import { ArrowRight } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { LiquidMetalSurface } from "@/components/ui/liquid-metal-surface";
import { ROUTES } from "@/lib/routes";

export function LiquidMetalAppLink({ label }: { label: string }) {
  return (
    <Button
      asChild
      className="liquid-metal-button mt-7 h-14 min-w-44 gap-3 rounded-full border-0 px-7 text-base"
    >
      <a href={ROUTES.HOME} data-testid="hero-open-app">
        <LiquidMetalSurface />
        <span className="relative">{label}</span>
        <ArrowRight aria-hidden className="relative size-4!" />
      </a>
    </Button>
  );
}
