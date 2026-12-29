import { ChatDots, DotsThree, GearSix, Globe, SignOut, UsersThree } from "@phosphor-icons/react";
import { formatBalanceUsd } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { env } from "@/env";
import { DESKTOP_RELEASES_URL, FEEDBACK_ISSUES_URL, getCommunityLink } from "@/lib/community-link";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { siteUrl } from "@/site/lib/routes";
import { SidebarIcon } from "./sidebar-icon";

const MARKETING_PRIVACY_URL = siteUrl("/privacy");
const MARKETING_TERMS_URL = siteUrl("/terms");

interface SidebarAccountMenuProps {
  expanded: boolean;
  mobile?: boolean;
  userInitials: string;
  userName?: string | null;
  userEmail?: string | null;
  onBeforeAction?: () => void;
  onBeforeModalAction?: () => void;
  isAdmin: boolean;
  selfHostMode: boolean;
  featureGuideUrl?: string;
  navigationState?: { restoreMobileMenuFocus: boolean };
  onOpenSettings: () => void;
  onOpenFeedback: () => void;
  onSignOut: () => void | Promise<void>;
  desktopMode?: boolean;
  balance?: number | null;
  onOpenBalance?: () => void;
}

export function SidebarAccountMenu({
  expanded,
  mobile = false,
  userInitials,
  userName,
  userEmail,
  onBeforeAction,
  onBeforeModalAction,
  isAdmin,
  selfHostMode,
  desktopMode = env.VITE_DESKTOP_MODE,
  featureGuideUrl,
  navigationState,
  onOpenSettings,
  onOpenFeedback,
  onSignOut,
  balance,
  onOpenBalance,
}: SidebarAccountMenuProps) {
  const { t, i18n } = useTranslation(["app", "common"]);
  const communityLink = getCommunityLink({
    locale: i18n.resolvedLanguage,
    discordUrl: env.VITE_DISCORD_URL,
  });
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const moreLabel = t("sidebar.more");

  const handleOpenSettings = () => {
    onBeforeModalAction?.();
    onBeforeAction?.();
    onOpenSettings();
  };

  const handleOpenBalance = () => {
    onBeforeModalAction?.();
    onBeforeAction?.();
    onOpenBalance?.();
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

  const languageOptions = (
    <DropdownMenuRadioGroup
      aria-label={t("common:languageSwitcher.label")}
      className={mobile ? "ml-auto flex gap-1" : undefined}
      value={language}
      onValueChange={handleLanguageChange}
    >
      {(["en", "zh-CN"] as const).map((option) => (
        <DropdownMenuRadioItem
          key={option}
          value={option}
          className={
            mobile ? "px-2 text-xs data-[state=checked]:bg-accent [&>span]:hidden" : undefined
          }
        >
          {t(`common:languageSwitcher.options.${option}`)}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );

  const avatar = (
    <Avatar className="size-7">
      <AvatarFallback className="bg-[#ffcca0] text-xs font-semibold text-[#392a20]">
        {userInitials}
      </AvatarFallback>
    </Avatar>
  );

  const trigger = (
    <DropdownMenuTrigger asChild>
      <button
        type="button"
        data-sidebar-account-trigger
        aria-label={expanded ? undefined : moreLabel}
        className={cn(
          "flex items-center rounded-[10px] transition-colors hover:bg-accent/55 data-[state=open]:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          expanded ? "w-full gap-2 px-2 py-2 text-left" : "h-10 w-10 justify-center rounded-xl",
        )}
      >
        {avatar}
        {expanded && (
          <>
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              <span className="truncate text-[12.5px] font-medium text-foreground">
                {userName ?? "Berryon"}
              </span>
            </span>
            <DotsThree
              size={16}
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
    <DropdownMenu handoffScope={userEmail}>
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
        side={mobile ? "top" : "right"}
        align={mobile ? "start" : "end"}
        sideOffset={mobile ? 8 : 20}
        collisionPadding={8}
        className="max-h-[var(--radix-dropdown-menu-content-available-height)] w-[260px] max-w-[calc(100vw-1rem)] overflow-y-auto [&_[role=menuitem]]:gap-2.5 [&_[role=menuitem]]:rounded-[9px] [&_[role=menuitem]]:text-[13px] [&_[role=menuitem]>svg]:text-muted-foreground"
      >
        <DropdownMenuLabel className="flex items-center gap-2.5 font-normal">
          {avatar}
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-sm font-semibold">{userName ?? "Berryon"}</span>
            <span className="truncate text-xs text-muted-foreground">{userEmail}</span>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {balance === undefined ? null : (
          <DropdownMenuItem onSelectAfterClose={handleOpenBalance}>
            <SidebarIcon name="balance" />
            {t("sidebar.balance")}
            <span className="ml-auto text-xs text-muted-foreground tabular-nums">
              {balance === null ? t("sidebar.balanceUnknown") : formatBalanceUsd(balance)}
            </span>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelectAfterClose={handleOpenSettings}>
          <GearSix aria-hidden={true} />
          {t("sidebar.settings")}
        </DropdownMenuItem>
        {isAdmin && (
          <DropdownMenuItem asChild>
            <Link to={ROUTES.ADMIN} state={navigationState} onClick={onBeforeAction}>
              <SidebarIcon name="admin" />
              {t("header.admin")}
            </Link>
          </DropdownMenuItem>
        )}
        {mobile ? (
          <div className="flex items-center px-3 text-[13px]">
            <Globe className="mr-2.5 size-4 text-muted-foreground" aria-hidden={true} />
            {t("common:languageSwitcher.label")}
            {languageOptions}
          </div>
        ) : (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="px-3 py-2 [&>svg:last-child]:ml-0">
              <Globe aria-hidden={true} />
              {t("common:languageSwitcher.label")}
              <span className="ml-auto text-xs text-muted-foreground">
                {t(`common:languageSwitcher.options.${language}`)}
              </span>
            </DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent>{languageOptions}</DropdownMenuSubContent>
            </DropdownMenuPortal>
          </DropdownMenuSub>
        )}
        <DropdownMenuSeparator />
        {selfHostMode ? (
          <DropdownMenuItem asChild>
            <a
              href={FEEDBACK_ISSUES_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onBeforeAction}
            >
              <ChatDots aria-hidden={true} />
              {t("sidebar.feedback")}
              <SidebarIcon name="out" className="ml-auto opacity-60" />
            </a>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelectAfterClose={handleOpenFeedback}>
            <ChatDots aria-hidden={true} />
            {t("sidebar.feedback")}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild>
          <a
            href={communityLink.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onBeforeAction}
          >
            <UsersThree aria-hidden={true} />
            {t("sidebar.community")}
            <SidebarIcon name="out" className="ml-auto opacity-60" />
          </a>
        </DropdownMenuItem>
        {featureGuideUrl && (
          <DropdownMenuItem asChild>
            <a
              href={featureGuideUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onBeforeAction}
            >
              <SidebarIcon name="feature-guide" />
              {t("sidebar.featureGuide")}
              <SidebarIcon name="out" className="ml-auto opacity-60" />
            </a>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild>
          {selfHostMode && !desktopMode ? (
            <Link to="/releases" state={navigationState} onClick={onBeforeAction}>
              <SidebarIcon name="whats-new" />
              {t("sidebar.changelog")}
            </Link>
          ) : (
            <a
              href={desktopMode ? DESKTOP_RELEASES_URL : siteUrl("/changelog")}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onBeforeAction}
            >
              <SidebarIcon name="whats-new" />
              {t("sidebar.changelog")}
              <SidebarIcon name="out" className="ml-auto opacity-60" />
            </a>
          )}
        </DropdownMenuItem>

        <DropdownMenuSeparator />
        {!env.VITE_DESKTOP_MODE && (
          <DropdownMenuItem onSelect={handleSignOut}>
            <SignOut aria-hidden={true} />
            {t("header.signOut")}
          </DropdownMenuItem>
        )}
        <div className="flex items-center justify-center text-muted-foreground">
          <DropdownMenuItem asChild className="text-xs!">
            <a href={MARKETING_PRIVACY_URL} onClick={onBeforeAction}>
              {t("common:legal.privacy")}
            </a>
          </DropdownMenuItem>
          <span aria-hidden="true">·</span>
          <DropdownMenuItem asChild className="text-xs!">
            <a href={MARKETING_TERMS_URL} onClick={onBeforeAction}>
              {t("common:legal.terms")}
            </a>
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
