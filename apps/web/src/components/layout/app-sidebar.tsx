import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router";
import { BetaBadge } from "@/components/common/beta-badge";
import { Logo } from "@/components/common/logo";
import { SidebarAccountMenu } from "@/components/layout/sidebar-account-menu";
import { SidebarCommerceCard } from "@/components/layout/sidebar-commerce-card";
import { useSettingsModal } from "@/components/settings/settings-context";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { env } from "@/env";
import { useUserMe } from "@/hooks/use-user-me";
import { clearAdminQueryCache } from "@/lib/admin-query-cache";
import { authClient, useSession } from "@/lib/auth-client";
import { getAccountInitials, useDesktopAccount } from "@/lib/desktop-account";
import { getFeatureGuideUrl } from "@/lib/feature-guide";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { canUseVideoWorkspace } from "@/lib/video-workspace";
import { SidebarIcon } from "./sidebar-icon";
import {
  buildSidebarNavGroups,
  isSidebarItemActive,
  type SidebarNavItem,
} from "./sidebar-navigation";
import { SidebarNewButton } from "./sidebar-new-button";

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
  const desktopAccount = useDesktopAccount();

  const handleInternalNavigation = () => {
    onRequestClose?.();
  };
  const handleOpenBilling = () => {
    onBeforeModalAction?.();
    onRequestClose?.();
    openSettingsModal("billing");
  };
  const handleSignOut = async () => {
    clearAdminQueryCache(queryClient);
    await authClient.signOut();
    // After sign-out, so a refetch cannot repopulate it: the sidebar admin link reads user/me.
    queryClient.removeQueries({ queryKey: ["user", "me"] });
    navigate(ROUTES.LOGIN);
  };

  const berryonUser = desktopAccount?.user;
  const userInitials = berryonUser
    ? getAccountInitials(berryonUser)
    : session?.user.name
        ?.split(" ")
        .map((name) => name[0])
        .join("")
        .toUpperCase()
        .slice(0, 2) || "U";
  const canUseVideo = canUseVideoWorkspace(userData);
  const navGroups = buildSidebarNavGroups({
    t: (key) => t(key),
    canUseVideo,
    selfHostMode,
  });
  const toggleLabel = t(isExpanded ? "sidebar.collapse" : "sidebar.expand");

  const renderNavItem = (item: SidebarNavItem) => {
    const isActive = isSidebarItemActive(item.href, location.pathname);
    const railLabel = item.badge ? `${item.title} (${item.badge})` : item.title;
    const linkProps = {
      onClick: handleInternalNavigation,
      "aria-label": isExpanded ? undefined : railLabel,
      "data-sidebar-item": item.icon,
      className: cn(
        "flex items-center rounded-[10px] text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
        isExpanded ? "h-[37px] gap-3 px-3" : "size-10 justify-center",
        isActive
          ? "bg-accent text-foreground font-semibold"
          : "text-foreground/80 hover:bg-accent/60 hover:text-foreground",
      ),
    };
    const content = (
      <>
        <SidebarIcon name={item.icon} />
        {isExpanded && <span className="truncate">{item.title}</span>}
        {isExpanded && item.badge && (
          <BetaBadge
            label={item.badge}
            className="absolute right-2 top-2 h-4 rounded-[5px] border-0 bg-foreground/5 px-1 text-[9px] normal-case tracking-normal"
          />
        )}
      </>
    );
    const link = item.outsideRouter ? (
      <a href={item.href} {...linkProps}>
        {content}
      </a>
    ) : (
      <Link
        to={item.href}
        state={navigationState}
        aria-current={isActive ? "page" : undefined}
        {...linkProps}
      >
        {content}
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
        data-expanded={isExpanded}
        className={cn(
          "flex h-full min-h-0 flex-col border-r border-border/60 bg-card/50 transition-[width] duration-200 motion-reduce:transition-none",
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
          <div
            className={cn(
              "flex flex-col gap-4 [@media(max-height:520px)]:gap-1.5",
              !isExpanded && "items-center",
            )}
          >
            <div className="flex items-center gap-2">
              {isExpanded && (
                <Link
                  to={ROUTES.HOME}
                  state={navigationState}
                  onClick={handleInternalNavigation}
                  className="flex min-w-0 items-center gap-2 px-1 [&_img]:size-[26px]"
                >
                  <Logo size="md" />
                  <BetaBadge
                    label={t("sidebar.betaLabel")}
                    className="h-[18px] shrink-0 rounded-[5px] border-none bg-foreground/5 px-1.5 normal-case tracking-normal"
                  />
                </Link>
              )}
              {!mobile && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={toggleLabel}
                      aria-expanded={isExpanded}
                      onClick={() => setIsExpanded(!isExpanded)}
                      className={cn(
                        "ml-auto flex items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                        isExpanded ? "size-8" : "size-10",
                      )}
                    >
                      <SidebarIcon name="toggle" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right">{toggleLabel}</TooltipContent>
                </Tooltip>
              )}
            </div>
            <SidebarNewButton
              expanded={isExpanded}
              canUseVideo={canUseVideo}
              state={navigationState}
              onNavigate={handleInternalNavigation}
            />
          </div>
        </div>

        <nav
          data-sidebar-region="nav"
          aria-label={t("sidebar.navigation")}
          className={cn(
            "min-h-0 flex-1 overflow-y-auto px-3 py-1.5 [@media(max-height:520px)]:p-1.5",
            isExpanded ? "flex flex-col" : "flex flex-col items-center gap-1",
            mobile && "px-1.5",
          )}
        >
          {navGroups.map((group, index) => (
            <div
              key={group.id}
              data-sidebar-group={group.id}
              className={cn(
                index > 0 && (isExpanded ? "mt-4" : "mt-1 border-t border-border/60 pt-1"),
              )}
            >
              {isExpanded && group.title ? (
                <h2 className="px-3 pb-2 text-[11.5px] font-medium text-muted-foreground">
                  {group.title}
                </h2>
              ) : null}
              <ul
                className={cn(
                  !isExpanded
                    ? "flex flex-col items-center gap-1"
                    : group.id === "workspaces"
                      ? "grid auto-cols-fr grid-flow-col gap-2"
                      : "space-y-0.5",
                )}
              >
                {group.items.map(renderNavItem)}
              </ul>
            </div>
          ))}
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
            userName={berryonUser ? berryonUser.name || berryonUser.email : session?.user.name}
            userEmail={berryonUser ? berryonUser.email : session?.user.email}
            balance={
              desktopAccount?.aiSource === "cloud" ? desktopAccount.balanceMicroUsd : undefined
            }
            onOpenBalance={() => openSettingsModal("billing")}
            onBeforeAction={mobile ? onRequestClose : undefined}
            onBeforeModalAction={mobile ? onBeforeModalAction : undefined}
            isAdmin={userData?.isAdmin === true}
            featureGuideUrl={selfHostMode ? undefined : getFeatureGuideUrl("sidebar")}
            selfHostMode={selfHostMode}
            onOpenSettings={() => openSettingsModal("account")}
            navigationState={navigationState}
            onOpenFeedback={onOpenFeedback}
            onSignOut={handleSignOut}
          />
        </div>
      </aside>
    </TooltipProvider>
  );
}
