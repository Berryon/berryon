import { PlanBadge } from "@/components/layout/plan-badge";
import { useSettingsModal } from "@/components/settings/settings-context";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { env } from "@/env";
import { getCommunityLink } from "@/lib/community-link";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import {
  ChatDots,
  DotsThree,
  FileText,
  GearSix,
  LockKey,
  ShieldCheck,
  SidebarSimple,
  SignOut,
  UsersThree,
} from "@phosphor-icons/react";
import type { PlanTier } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

const MARKETING_PRIVACY_URL = "https://berryon.art/privacy";
const MARKETING_TERMS_URL = "https://berryon.art/terms";

interface SidebarAccountMenuProps {
  expanded: boolean;
  mobile?: boolean;
  userInitials: string;
  userName?: string | null;
  userEmail?: string | null;
  planTier: PlanTier;
  isAdmin?: boolean;
  onBeforeAction?: () => void;
  onBeforeModalAction?: () => void;
  onCollapse: () => void;
  onOpenFeedback: () => void;
  onSignOut: () => void | Promise<void>;
}

export function SidebarAccountMenu({
  expanded,
  mobile = false,
  userInitials,
  userName,
  userEmail,
  planTier,
  isAdmin,
  onBeforeAction,
  onBeforeModalAction,
  onCollapse,
  onOpenFeedback,
  onSignOut,
}: SidebarAccountMenuProps) {
  const { t, i18n } = useTranslation(["app", "common"]);
  const { openSettingsModal } = useSettingsModal();
  const communityLink = getCommunityLink({
    locale: i18n.resolvedLanguage,
    discordUrl: env.VITE_DISCORD_URL,
  });
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const moreLabel = t("sidebar.more");

  const handleOpenSettings = () => {
    onBeforeModalAction?.();
    onBeforeAction?.();
    openSettingsModal("account");
  };

  const handleOpenFeedback = () => {
    onBeforeModalAction?.();
    onBeforeAction?.();
    onOpenFeedback();
  };

  const handleSignOut = () => {
    onBeforeAction?.();
    void onSignOut();
  };

  const handleLanguageChange = (value: string) => {
    if (value !== "en" && value !== "zh-CN") return;
    void i18n.changeLanguage(value);
  };

  const trigger = (
    <DropdownMenuTrigger asChild>
      <button
        type="button"
        data-sidebar-account-trigger
        aria-label={expanded ? undefined : moreLabel}
        className={cn(
          "flex items-center rounded-xl transition-colors hover:bg-accent/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          expanded
            ? "w-full gap-3 px-2 py-2 text-left [@media(max-height:520px)]:gap-2 [@media(max-height:520px)]:py-1"
            : "h-11 w-11 justify-center",
        )}
      >
        <Avatar
          className={cn(
            "border border-border/80 bg-secondary/70",
            expanded
              ? "h-9 w-9 [@media(max-height:520px)]:h-8 [@media(max-height:520px)]:w-8"
              : "h-8 w-8",
          )}
        >
          <AvatarFallback className="bg-transparent text-sm font-medium text-foreground">
            {userInitials}
          </AvatarFallback>
        </Avatar>
        {expanded && (
          <>
            <span className="min-w-0 flex-1">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-sm font-medium text-foreground">
                  {userName ?? "Berryon"}
                </span>
                <PlanBadge tier={planTier} className="shrink-0" />
              </span>
              <span className="block truncate text-xs text-muted-foreground [@media(max-height:520px)]:hidden">
                {userEmail}
              </span>
            </span>
            <DotsThree
              size={18}
              weight="bold"
              className="shrink-0 text-muted-foreground"
              aria-hidden={true}
            />
          </>
        )}
      </button>
    </DropdownMenuTrigger>
  );

  return (
    <>
      <DropdownMenu>
        {expanded ? (
          trigger
        ) : (
          <TooltipProvider delayDuration={0}>
            <Tooltip>
              <TooltipTrigger asChild>{trigger}</TooltipTrigger>
              <TooltipContent side="right">{moreLabel}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}

        <DropdownMenuContent
          side={expanded ? "top" : "right"}
          align="start"
          sideOffset={8}
          className="max-h-[calc(100vh-1rem)] w-64 overflow-y-auto"
        >
          <DropdownMenuLabel className="font-normal">
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-sm font-medium">{userName ?? "Berryon"}</span>
                <PlanBadge tier={planTier} className="shrink-0" />
              </div>
              <span className="truncate text-xs text-muted-foreground">{userEmail}</span>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />

          <DropdownMenuItem onSelect={handleOpenSettings}>
            <GearSix aria-hidden={true} />
            {t("sidebar.settings")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={handleOpenFeedback}>
            <ChatDots aria-hidden={true} />
            {t("sidebar.feedback")}
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a
              href={communityLink.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onBeforeAction}
            >
              <UsersThree aria-hidden={true} />
              {t("sidebar.community")}
            </a>
          </DropdownMenuItem>
          {isAdmin && (
            <DropdownMenuItem asChild>
              <Link to={ROUTES.ADMIN} onClick={onBeforeAction}>
                <ShieldCheck aria-hidden={true} />
                {t("header.admin")}
              </Link>
            </DropdownMenuItem>
          )}

          <DropdownMenuSeparator />
          <DropdownMenuLabel className="px-3 pb-1 pt-2 text-xs font-normal text-muted-foreground">
            {t("common:languageSwitcher.label")}
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup value={language} onValueChange={handleLanguageChange}>
            {(["en", "zh-CN"] as const).map((option) => (
              <DropdownMenuRadioItem key={option} value={option}>
                {t(`common:languageSwitcher.options.${option}`)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>

          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <a href={MARKETING_PRIVACY_URL} onClick={onBeforeAction}>
              <LockKey aria-hidden={true} />
              {t("common:legal.privacy")}
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={MARKETING_TERMS_URL} onClick={onBeforeAction}>
              <FileText aria-hidden={true} />
              {t("common:legal.terms")}
            </a>
          </DropdownMenuItem>

          {expanded && !mobile && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onCollapse}>
                <SidebarSimple aria-hidden={true} />
                {t("sidebar.collapse")}
              </DropdownMenuItem>
            </>
          )}

          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={handleSignOut}>
            <SignOut aria-hidden={true} />
            {t("header.signOut")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
