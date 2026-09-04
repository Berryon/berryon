import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Gift } from "@phosphor-icons/react";
import { REFERRED_REWARD, REFERRER_REWARD } from "@repo/shared";
import { useTranslation } from "react-i18next";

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
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-border/70 bg-secondary/40 text-muted-foreground transition-[border-color,background-color,color] hover:border-border hover:bg-accent/70 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <Gift size={18} weight="duotone" aria-hidden={true} />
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
      className="group flex w-full items-center gap-3 rounded-xl border border-border/70 bg-secondary/35 px-3 py-2.5 text-left transition-[border-color,background-color] hover:border-border hover:bg-accent/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background [@media(max-height:520px)]:gap-2 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:py-1.5"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-background/50 text-primary [@media(max-height:520px)]:h-7 [@media(max-height:520px)]:w-7">
        <Gift size={17} weight="duotone" aria-hidden={true} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">{label}</span>
        <span className="block truncate text-[11px] leading-4 text-muted-foreground [@media(max-height:520px)]:hidden">
          {rewardCopy}
        </span>
      </span>
    </button>
  );
}
