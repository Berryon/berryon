import { CrownSimple } from "@phosphor-icons/react";
import type { PlanTier } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCount } from "@/i18n/format";

interface SidebarCommerceCardProps {
  expanded: boolean;
  planTier?: PlanTier;
  credits?: number;
  language: "zh-CN" | "en";
  onOpen: () => void;
}

const UNRESOLVED_VALUE = "\u2014";

export function SidebarCommerceCard({
  expanded,
  planTier,
  credits,
  language,
  onOpen,
}: SidebarCommerceCardProps) {
  const { t } = useTranslation(["app", "common"]);
  const openLabel = t("sidebar.openCommerceCenter");
  const planLabel = planTier ? t(`common:subscription.plans.${planTier}.name`) : UNRESOLVED_VALUE;
  const creditsLabel = credits === undefined ? UNRESOLVED_VALUE : formatCount(credits, language);

  if (!expanded) {
    return (
      <TooltipProvider delayDuration={0}>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onOpen}
              aria-label={openLabel}
              data-sidebar-commerce-card
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-border/70 bg-secondary/40 text-primary transition-colors hover:border-border hover:bg-accent/70 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <CrownSimple size={17} weight="duotone" aria-hidden={true} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">
            {planLabel} · {creditsLabel}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={openLabel}
      data-sidebar-commerce-card
      className="flex w-full items-center justify-between gap-2 rounded-lg border border-border/60 bg-secondary/40 px-2.5 py-1.5 text-left text-xs transition-colors hover:border-border hover:bg-accent/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
        <CrownSimple
          size={14}
          weight="duotone"
          className="shrink-0 text-primary/85"
          aria-hidden={true}
        />
        <span className="truncate">
          {planLabel} · {t("sidebar.credits")}
        </span>
      </span>
      <span className="shrink-0 font-semibold text-primary tabular-nums">{creditsLabel}</span>
    </button>
  );
}
