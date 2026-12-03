import { Gift } from "@phosphor-icons/react";
import { REFERRED_REWARD, REFERRER_REWARD } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface SidebarInviteCtaProps {
  expanded: boolean;
  onOpen: () => void;
}

export function SidebarInviteCta({ expanded, onOpen }: SidebarInviteCtaProps) {
  const { t } = useTranslation("app");
  const label = t("sidebar.inviteAndEarn");
  const rewardCopy =
    REFERRER_REWARD === REFERRED_REWARD
      ? t("sidebar.inviteReward", { count: REFERRER_REWARD })
      : t("sidebar.inviteRewardSplit", {
          referrerCount: REFERRER_REWARD,
          referredCount: REFERRED_REWARD,
        });

  if (!expanded) {
    return (
      <TooltipProvider delayDuration={0}>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onOpen}
              aria-label={label}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-border/60 bg-secondary/35 text-muted-foreground transition-colors hover:border-border hover:bg-accent/70 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <Gift size={17} weight="duotone" aria-hidden={true} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">{label}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      data-sidebar-invite
      title={rewardCopy}
      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <Gift size={14} weight="duotone" className="shrink-0 text-primary/85" aria-hidden={true} />
      <span className="truncate font-medium">{label}</span>
    </button>
  );
}
