import { formatBalanceUsd } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { SidebarIcon } from "./sidebar-icon";

interface SidebarCommerceCardProps {
  expanded: boolean;
  balanceMicroUsd?: number | null;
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
    balanceMicroUsd == null ? UNRESOLVED_VALUE : formatBalanceUsd(balanceMicroUsd);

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
              <SidebarIcon name="balance" className="size-[17px] text-primary" />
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
      className="flex w-full items-center justify-between gap-2 h-9 rounded-[10px] bg-secondary/40 px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
        <SidebarIcon name="balance" className="size-[17px] text-primary" />
        <span className="truncate">{t("sidebar.balance")}</span>
      </span>
      <span className="shrink-0 font-semibold text-primary tabular-nums">{balanceLabel}</span>
    </button>
  );
}
