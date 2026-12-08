import { Wallet } from "@phosphor-icons/react";
import { formatBalanceUsd } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface SidebarCommerceCardProps {
  expanded: boolean;
  balanceMicroUsd?: number;
  onOpen: () => void;
}

const UNRESOLVED_VALUE = "—";

export function SidebarCommerceCard({
  expanded,
  balanceMicroUsd,
  onOpen,
}: SidebarCommerceCardProps) {
  const { t } = useTranslation(["app", "common"]);
  const openLabel = t("sidebar.openCommerceCenter");
  const balanceLabel =
    balanceMicroUsd === undefined ? UNRESOLVED_VALUE : formatBalanceUsd(balanceMicroUsd);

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
              <Wallet size={17} weight="duotone" aria-hidden={true} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">
            {t("sidebar.balance")} · {balanceLabel}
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
        <Wallet
          size={14}
          weight="duotone"
          className="shrink-0 text-primary/85"
          aria-hidden={true}
        />
        <span className="truncate">{t("sidebar.balance")}</span>
      </span>
      <span className="shrink-0 font-semibold text-primary tabular-nums">{balanceLabel}</span>
    </button>
  );
}
