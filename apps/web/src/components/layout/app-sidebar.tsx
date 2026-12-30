import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { BetaBadge } from "@/components/common/beta-badge";
import { LanguageSwitcher } from "@/components/common/language-switcher";
import { Logo } from "@/components/common/logo";
import { SidebarAccountMenu } from "@/components/layout/sidebar-account-menu";
import { SidebarCommerceCard } from "@/components/layout/sidebar-commerce-card";
import { useSettingsModal } from "@/components/settings/settings-context";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { env } from "@/env";
import { useUserMe } from "@/hooks/use-user-me";
import { useSession } from "@/lib/auth-client";
import { getAccountInitials, useDesktopAccount } from "@/lib/desktop-account";
import { getFeatureGuideUrl } from "@/lib/feature-guide";
import { ROUTES } from "@/lib/routes";
import { signOutAccount } from "@/lib/sign-out";
import { cn } from "@/lib/utils";
import { canUseVideoWorkspace } from "@/lib/video-workspace";
import { useStudioActivity } from "@/stores/use-studio-activity";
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
  studioHref?: string;
  /** Overrides VITE_SELF_HOST_MODE for unit tests. */
  selfHostMode?: boolean;
}

function SidebarNavLink({
  item,
  expanded,
  active,
  needsLogin,
  activeTaskCount,
  state,
  onNavigate,
}: {
  item: SidebarNavItem;
  expanded: boolean;
  active: boolean;
  needsLogin: boolean;
  activeTaskCount: number;
  state?: { restoreMobileMenuFocus: boolean };
  onNavigate?: () => void;
}) {
  const ItemIcon = item.icon;
  const artwork = typeof ItemIcon === "string";
  const linkProps = {
    onClick: onNavigate,
    "data-sidebar-item": item.id,
    "aria-label": expanded ? undefined : item.title,
    className: cn(
      "relative flex h-10 items-center rounded-lg text-[13.5px] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
      expanded ? "gap-3 px-3" : "w-10 justify-center",
      active
        ? "bg-white/[0.09] font-medium text-foreground"
        : "text-foreground/75 hover:bg-white/[0.05] hover:text-foreground",
      artwork && "sidebar-tile",
    ),
  };
  const content = (
    <>
      {artwork ? (
        <SidebarIcon name={ItemIcon} />
      ) : (
        <ItemIcon className="size-[19px] shrink-0" weight={active ? "fill" : "regular"} />
      )}
      {expanded ? <span className="min-w-0 flex-1 truncate">{item.title}</span> : null}
      {activeTaskCount > 0 ? (
        expanded ? (
          <span className="flex items-center gap-1.5 text-xs text-foreground/85 tabular-nums">
            <span className="size-1.5 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />
            {activeTaskCount}
          </span>
        ) : (
          <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-primary" />
        )
      ) : null}
    </>
  );
  const link = item.outsideRouter ? (
    <a href={item.href} {...linkProps}>
      {content}
    </a>
  ) : (
    <Link
      to={needsLogin ? ROUTES.LOGIN : item.href}
      state={needsLogin ? { from: { pathname: item.href } } : state}
      aria-current={active ? "page" : undefined}
      {...linkProps}
    >
      {content}
    </Link>
  );
  if (expanded) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{item.title}</TooltipContent>
    </Tooltip>
  );
}

export function AppSidebar({
  mobile = false,
  expanded = true,
  onExpandedChange,
  onOpenFeedback,
  onBeforeModalAction,
  onRequestClose,
  studioHref,
  selfHostMode = env.VITE_SELF_HOST_MODE,
}: AppSidebarProps) {
  const { data: session, isPending: isSessionPending } = useSession();
  const { data: userData } = useUserMe();
  const desktopAccount = useDesktopAccount();
  const activeTaskCount = useStudioActivity((state) => state.activeTaskCount);
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation(["app", "common"]);
  const { openSettingsModal } = useSettingsModal();
  const [signingOut, setSigningOut] = useState(false);
  const signingOutRef = useRef(false);

  const isExpanded = mobile || expanded;
  const navigationState = mobile ? MOBILE_SIDEBAR_NAVIGATION_STATE : undefined;
  const isSignedIn = Boolean(session);
  const canUseVideo = isSignedIn ? canUseVideoWorkspace(userData) : !isSessionPending;
  const toggleLabel = t(isExpanded ? "sidebar.collapse" : "sidebar.expand");
  const navGroups = buildSidebarNavGroups({
    t: (key) => t(key),
    canUseVideo,
    selfHostMode,
    studioHref,
  });
  const berryonUser = desktopAccount?.user;
  const paysFromBalance = !selfHostMode || desktopAccount?.aiSource === "cloud";
  const userInitials = berryonUser
    ? getAccountInitials(berryonUser)
    : session?.user.name
        ?.split(" ")
        .map((name) => name[0])
        .join("")
        .toUpperCase()
        .slice(0, 2) || "U";

  const handleSignOut = async () => {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    setSigningOut(true);
    const signedOut = await signOutAccount(queryClient);
    signingOutRef.current = false;
    setSigningOut(false);
    if (!signedOut) {
      toast.error(t("header.signOutFailed"));
      return;
    }
    navigate(ROUTES.LOGIN);
  };

  return (
    <TooltipProvider delayDuration={0}>
      <aside
        data-app-sidebar
        data-expanded={isExpanded}
        className={cn(
          "flex h-full min-h-0 flex-col border-r border-white/[0.06] bg-background transition-[width] duration-200 motion-reduce:transition-none",
          isExpanded ? "w-[216px]" : "w-16",
          mobile && "w-full border-r-0",
        )}
      >
        <div className="flex h-14 shrink-0 items-center gap-2 px-3">
          {isExpanded ? (
            <Link
              to={ROUTES.HOME}
              state={navigationState}
              onClick={onRequestClose}
              className="flex min-w-0 items-center gap-2 px-1 [&_img]:size-[26px]"
            >
              <Logo size="md" />
              <BetaBadge
                label={t("sidebar.betaLabel")}
                className="h-[18px] shrink-0 rounded-[5px] border-none bg-foreground/5 px-1.5 normal-case tracking-normal"
              />
            </Link>
          ) : null}
          {mobile ? null : (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={toggleLabel}
                  aria-expanded={isExpanded}
                  onClick={() => onExpandedChange?.(!isExpanded)}
                  className={cn(
                    "flex items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                    isExpanded ? "ml-auto size-8" : "mx-auto size-10",
                  )}
                >
                  <SidebarIcon name="toggle" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">{toggleLabel}</TooltipContent>
            </Tooltip>
          )}
        </div>

        <nav
          aria-label={t("sidebar.navigation")}
          className={cn(
            "flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-3 py-2",
            !isExpanded && "items-center",
          )}
        >
          {isSignedIn ? (
            <SidebarNewButton
              expanded={isExpanded}
              canUseVideo={canUseVideo}
              state={navigationState}
              onNavigate={() => onRequestClose?.()}
            />
          ) : null}
          {navGroups.map((group) => (
            <div key={group.id} data-sidebar-group={group.id}>
              {isExpanded && group.title ? (
                <h2 className="px-3 pb-2 text-[11.5px] font-medium text-muted-foreground">
                  {group.title}
                </h2>
              ) : null}
              <div
                className={cn(
                  isExpanded && group.id === "canvases"
                    ? "grid grid-cols-2 gap-2"
                    : "flex flex-col gap-0.5",
                )}
              >
                {group.items.map((item) => (
                  <SidebarNavLink
                    key={item.id}
                    item={item}
                    expanded={isExpanded}
                    active={isSidebarItemActive(item.href, location.pathname)}
                    needsLogin={!isSignedIn && !isSessionPending && !item.public}
                    activeTaskCount={item.id === "studio" ? activeTaskCount : 0}
                    state={navigationState}
                    onNavigate={onRequestClose}
                  />
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="shrink-0 p-3">
          {isSignedIn ? (
            <div className={cn("flex flex-col gap-2", !isExpanded && "items-center")}>
              {paysFromBalance ? (
                <SidebarCommerceCard
                  expanded={isExpanded}
                  balanceMicroUsd={
                    selfHostMode ? desktopAccount?.balanceMicroUsd : userData?.balanceMicroUsd
                  }
                  onOpen={() => {
                    onBeforeModalAction?.();
                    onRequestClose?.();
                    openSettingsModal("billing");
                  }}
                />
              ) : null}
              <SidebarAccountMenu
                expanded={isExpanded}
                mobile={mobile}
                userInitials={userInitials}
                userName={berryonUser ? berryonUser.name || berryonUser.email : session?.user.name}
                userEmail={berryonUser ? berryonUser.email : session?.user.email}
                onBeforeAction={mobile ? onRequestClose : undefined}
                onBeforeModalAction={mobile ? onBeforeModalAction : undefined}
                navigationState={navigationState}
                isAdmin={userData?.isAdmin === true}
                selfHostMode={selfHostMode}
                featureGuideUrl={selfHostMode ? undefined : getFeatureGuideUrl("sidebar")}
                onOpenSettings={() => openSettingsModal("account")}
                onOpenFeedback={onOpenFeedback}
                onSignOut={handleSignOut}
                signingOut={signingOut}
              />
            </div>
          ) : isSessionPending ? null : isExpanded ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] text-muted-foreground">{t("sidebar.language")}</span>
                <LanguageSwitcher />
              </div>
              <Button asChild className="h-10 w-full rounded-lg text-[13.5px] font-semibold">
                <Link to={ROUTES.LOGIN} state={{ from: location }}>
                  {t("sidebar.signIn")}
                </Link>
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center">
              <LanguageSwitcher compact />
            </div>
          )}
        </div>
      </aside>
    </TooltipProvider>
  );
}
