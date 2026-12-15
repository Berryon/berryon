import { Sidebar } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router";
import { BetaBadge } from "@/components/common/beta-badge";
import { Logo, LogoIcon } from "@/components/common/logo";
import { SidebarAccountMenu } from "@/components/layout/sidebar-account-menu";
import { SidebarCommerceCard } from "@/components/layout/sidebar-commerce-card";
import { useSettingsModal } from "@/components/settings/settings-context";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { env } from "@/env";
import { useUserMe } from "@/hooks/use-user-me";
import { clearAdminQueryCache } from "@/lib/admin-query-cache";
import { authClient, useSession } from "@/lib/auth-client";
import { getFeatureGuideUrl } from "@/lib/feature-guide";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { canUseVideoWorkspace } from "@/lib/video-workspace";
import { siteUrl } from "@/site/lib/routes";
import {
  buildSidebarNavGroups,
  isSidebarItemActive,
  type SidebarNavItem,
} from "./sidebar-navigation";
import { SidebarNewButton } from "./sidebar-new-button";
import { SidebarRecents } from "./sidebar-recents";

const MARKETING_CHANGELOG_URL = siteUrl("/changelog");
const MOBILE_SIDEBAR_NAVIGATION_STATE = { restoreMobileMenuFocus: true } as const;

interface AppSidebarProps {
  mobile?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  onOpenFeedback: () => void;
  onBeforeModalAction?: () => void;
  onRequestClose?: () => void;
  /** Overrides VITE_SELF_HOST_MODE for unit tests. */
  selfHostMode?: boolean;
}

export function AppSidebar({
  mobile = false,
  expanded,
  onExpandedChange,
  onOpenFeedback,
  onBeforeModalAction,
  onRequestClose,
  selfHostMode = env.VITE_SELF_HOST_MODE,
}: AppSidebarProps) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const [internalExpanded, setInternalExpanded] = useState(true);
  const isExpanded = mobile || (expanded ?? internalExpanded);
  const setIsExpanded = onExpandedChange ?? setInternalExpanded;
  const { t } = useTranslation(["app", "common"]);
  const { openSettingsModal } = useSettingsModal();
  const navigationState = mobile ? MOBILE_SIDEBAR_NAVIGATION_STATE : undefined;

  const { data: userData } = useUserMe();

  const handleInternalNavigation = () => {
    onRequestClose?.();
  };
  const handleOpenBilling = () => {
    onBeforeModalAction?.();
    onRequestClose?.();
    openSettingsModal("billing");
  };
  const handleCollapse = () => {
    setIsExpanded(false);
  };
  const handleExpand = () => {
    setIsExpanded(true);
  };
  const handleSignOut = async () => {
    clearAdminQueryCache(queryClient);
    await authClient.signOut();
    // After sign-out, so a refetch cannot repopulate it: the sidebar admin link reads user/me.
    queryClient.removeQueries({ queryKey: ["user", "me"] });
    navigate(ROUTES.LOGIN);
  };

  const userInitials =
    session?.user.name
      ?.split(" ")
      .map((name) => name[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "U";
  const canUseVideo = canUseVideoWorkspace(userData);
  const navGroups = buildSidebarNavGroups({
    t: (key) => t(key),
    canUseVideo,
    isAdmin: userData?.isAdmin,
    selfHostMode,
    featureGuideUrl: getFeatureGuideUrl("sidebar"),
    marketingChangelogUrl: MARKETING_CHANGELOG_URL,
  });

  const renderNavItem = (item: SidebarNavItem) => {
    const isExternal = item.external === true;
    const isActive = isSidebarItemActive(item, location.pathname);
    const navClassName = cn(
      "flex items-center rounded-lg border text-[13px] font-medium transition-colors",
      isExpanded ? "gap-2.5 px-2.5 py-[5px]" : "h-10 w-10 justify-center rounded-xl",
      isActive
        ? "border-border/60 bg-accent text-foreground"
        : "border-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground",
    );
    const navContent = (
      <>
        <item.icon
          size={16}
          weight={isActive ? "fill" : "regular"}
          className="shrink-0"
          aria-hidden={true}
        />
        {isExpanded ? <span className="truncate">{item.title}</span> : null}
        {isExpanded && item.badge ? (
          <BetaBadge label={item.badge} className="ml-auto h-4 shrink-0 px-1 text-[9px]" />
        ) : null}
      </>
    );
    // The rail has no room for the badge, so it rides along in the accessible name and tooltip.
    const railLabel = item.badge ? `${item.title} (${item.badge})` : item.title;
    const link = isExternal ? (
      <a
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={isExpanded ? undefined : railLabel}
        className={navClassName}
      >
        {navContent}
      </a>
    ) : (
      <Link
        to={item.href}
        state={navigationState}
        onClick={handleInternalNavigation}
        aria-label={isExpanded ? undefined : railLabel}
        aria-current={isActive ? "page" : undefined}
        className={navClassName}
      >
        {navContent}
      </Link>
    );

    if (isExpanded) return <li key={item.href}>{link}</li>;
    return (
      <li key={item.href}>
        <Tooltip>
          <TooltipTrigger asChild>{link}</TooltipTrigger>
          <TooltipContent side="right">{railLabel}</TooltipContent>
        </Tooltip>
      </li>
    );
  };

  return (
    <TooltipProvider delayDuration={0}>
      <aside
        data-app-sidebar
        className={cn(
          "flex h-full min-h-0 flex-col border-r border-border/60 bg-card/45 transition-all duration-200",
          isExpanded ? "w-[232px]" : "w-20",
          mobile && "w-full rounded-[24px] border border-border/70 bg-card/95 shadow-none",
        )}
      >
        <div
          data-sidebar-region="top"
          className={cn(
            "shrink-0 px-3 pb-2.5 pt-3 [@media(max-height:520px)]:p-2",
            mobile && "px-2",
          )}
        >
          {isExpanded ? (
            <div className="space-y-2.5 [@media(max-height:520px)]:space-y-1.5">
              <Link
                to={ROUTES.HOME}
                state={navigationState}
                onClick={handleInternalNavigation}
                className="flex min-w-0 items-center gap-2 px-1 [&_img]:h-6 [&_img]:w-6 [&_span]:text-sm"
              >
                <Logo size="lg" />
                <BetaBadge label={t("sidebar.betaLabel")} className="shrink-0" />
              </Link>
              <SidebarNewButton
                expanded={true}
                canUseVideo={canUseVideo}
                state={navigationState}
                onNavigate={handleInternalNavigation}
              />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    to={ROUTES.HOME}
                    state={navigationState}
                    onClick={handleInternalNavigation}
                    aria-label={t("sidebar.home")}
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-accent/70 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <LogoIcon size="md" />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right">{t("sidebar.home")}</TooltipContent>
              </Tooltip>
              <SidebarNewButton
                expanded={false}
                canUseVideo={canUseVideo}
                state={navigationState}
                onNavigate={handleInternalNavigation}
              />
            </div>
          )}
        </div>

        <nav
          data-sidebar-region="nav"
          aria-label={t("sidebar.navigation")}
          className={cn(
            "min-h-0 flex-1 overflow-y-auto px-2.5 py-1.5 [@media(max-height:520px)]:p-1.5",
            isExpanded ? "flex flex-col" : "flex flex-col items-center gap-1",
            mobile && "px-1.5",
          )}
        >
          {navGroups.map((group, index) => (
            <div
              key={group.id}
              data-sidebar-group={group.id}
              className={cn(
                index > 0 && (isExpanded ? "mt-2.5" : "mt-1 border-t border-border/60 pt-1"),
              )}
            >
              {isExpanded && group.title ? (
                <h2 className="px-2.5 pb-1 text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground/75">
                  {group.title}
                </h2>
              ) : null}
              <ul className={cn(isExpanded ? "space-y-0.5" : "flex flex-col items-center gap-1")}>
                {group.items.map(renderNavItem)}
              </ul>
            </div>
          ))}
          {isExpanded && session?.user.id ? (
            <SidebarRecents
              ownerId={session.user.id}
              canUseVideo={canUseVideo}
              onNavigate={handleInternalNavigation}
              state={navigationState}
            />
          ) : null}
        </nav>

        <div
          data-sidebar-region="footer"
          className={cn(
            "shrink-0 border-t border-border/60 p-2.5 [@media(max-height:520px)]:p-1.5",
            isExpanded
              ? "space-y-1.5 [@media(max-height:520px)]:space-y-1"
              : "flex flex-col items-center gap-1.5",
            mobile && "px-2",
          )}
        >
          {selfHostMode ? null : (
            <SidebarCommerceCard
              expanded={isExpanded}
              balanceMicroUsd={userData?.balanceMicroUsd}
              onOpen={handleOpenBilling}
            />
          )}
          <SidebarAccountMenu
            expanded={isExpanded}
            mobile={mobile}
            userInitials={userInitials}
            userName={session?.user.name}
            userEmail={session?.user.email}
            onBeforeAction={mobile ? onRequestClose : undefined}
            onBeforeModalAction={mobile ? onBeforeModalAction : undefined}
            onCollapse={handleCollapse}
            onOpenFeedback={onOpenFeedback}
            onSignOut={handleSignOut}
          />
          {!isExpanded && !mobile ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={handleExpand}
                  aria-label={t("sidebar.expand")}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Sidebar size={17} aria-hidden={true} />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">{t("sidebar.expand")}</TooltipContent>
            </Tooltip>
          ) : null}
        </div>
      </aside>
    </TooltipProvider>
  );
}
