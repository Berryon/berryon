import {
  BookOpenText,
  FolderSimple,
  House,
  ImageSquare,
  ImagesSquare,
  Kanban,
  Megaphone,
  Palette,
  Plus,
  Sidebar,
} from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router";
import { BetaBadge } from "@/components/common/beta-badge";
import { Logo, LogoIcon } from "@/components/common/logo";
import { SidebarAccountMenu } from "@/components/layout/sidebar-account-menu";
import type { SidebarNavItem } from "@/components/layout/sidebar-admin-navigation";
import { buildAdminSidebarNavItems } from "@/components/layout/sidebar-admin-navigation";
import { SidebarCommerceCard } from "@/components/layout/sidebar-commerce-card";
import { SidebarInviteCta } from "@/components/layout/sidebar-invite-cta";
import { CreateProjectDialog } from "@/components/projects/create-project-dialog";
import { useSettingsModal } from "@/components/settings/settings-context";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { adminQueryKeys, clearAdminQueryCache } from "@/lib/admin-query-cache";
import { api } from "@/lib/api";
import { authClient, useSession } from "@/lib/auth-client";
import { getFeatureGuideUrl } from "@/lib/feature-guide";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { siteUrl } from "../../../marketing/lib/routes";

const MARKETING_CHANGELOG_URL = siteUrl("/changelog");
const MOBILE_SIDEBAR_NAVIGATION_STATE = { restoreMobileMenuFocus: true } as const;

interface AppSidebarProps {
  mobile?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  onOpenFeedback: () => void;
  onBeforeModalAction?: () => void;
  onRequestClose?: () => void;
}

export function AppSidebar({
  mobile = false,
  expanded,
  onExpandedChange,
  onOpenFeedback,
  onBeforeModalAction,
  onRequestClose,
}: AppSidebarProps) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const userId = session?.user.id;
  const location = useLocation();
  const navigate = useNavigate();
  const [internalExpanded, setInternalExpanded] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const isExpanded = mobile || (expanded ?? internalExpanded);
  const setIsExpanded = onExpandedChange ?? setInternalExpanded;
  const { t, i18n } = useTranslation(["app", "common"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const { openSettingsModal } = useSettingsModal();
  const navigationState = mobile ? MOBILE_SIDEBAR_NAVIGATION_STATE : undefined;

  const { data: adminData } = useQuery({
    queryKey: adminQueryKeys.check(userId),
    queryFn: async () => {
      const res = await api.api.admin.check.$get();
      const json = await res.json();
      if (!json.success) return { isAdmin: false };
      return json.data;
    },
    enabled: Boolean(userId),
    retry: false,
  });
  const { data: userData } = useQuery({
    queryKey: ["user", "me"],
    queryFn: async () => {
      const response = await api.api.user.me.$get();
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || "Failed to fetch user data");
      return json.data;
    },
  });

  const handleInternalNavigation = () => {
    onRequestClose?.();
  };
  const handleOpenBilling = () => {
    onBeforeModalAction?.();
    onRequestClose?.();
    openSettingsModal("billing");
  };
  const handleOpenReferral = () => {
    onBeforeModalAction?.();
    onRequestClose?.();
    openSettingsModal("referral");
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
    navigate(ROUTES.LOGIN);
  };

  const userInitials =
    session?.user.name
      ?.split(" ")
      .map((name) => name[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "U";
  const planTier = userData?.plan?.effectiveTier;
  const badgeTier = planTier ?? "free";
  const navItems: SidebarNavItem[] = [
    { title: t("sidebar.home"), href: ROUTES.HOME, icon: House },
    { title: t("sidebar.projects"), href: ROUTES.PROJECTS, icon: Kanban },
    { title: t("sidebar.brandKits"), href: ROUTES.BRAND_KITS, icon: Palette },
    { title: t("sidebar.explore"), href: ROUTES.EXPLORE, icon: ImageSquare },
    { title: t("sidebar.assets"), href: ROUTES.ASSETS, icon: FolderSimple },
    { title: t("sidebar.moodboards"), href: ROUTES.MOODBOARDS, icon: ImagesSquare },
    ...buildAdminSidebarNavItems({ isAdmin: adminData?.isAdmin, title: t("header.admin") }),
    {
      title: t("sidebar.featureGuide"),
      href: getFeatureGuideUrl("sidebar"),
      icon: BookOpenText,
      external: true,
    },
    {
      title: t("sidebar.changelog"),
      href: MARKETING_CHANGELOG_URL,
      icon: Megaphone,
      external: true,
    },
  ];

  return (
    <TooltipProvider delayDuration={0}>
      <aside
        data-app-sidebar
        className={cn(
          "flex h-full min-h-0 flex-col border-r border-border/70 bg-transparent transition-all duration-200",
          isExpanded ? "w-64" : "w-20",
          mobile && "w-full rounded-[24px] border border-border/70 bg-card/95 shadow-none",
        )}
      >
        <div
          data-sidebar-region="top"
          className={cn(
            "shrink-0 border-b border-border/70 p-4 [@media(max-height:520px)]:p-2",
            mobile && "px-1",
          )}
        >
          {isExpanded ? (
            <div className="space-y-3 [@media(max-height:520px)]:space-y-1.5">
              <Link
                to={ROUTES.HOME}
                state={navigationState}
                onClick={handleInternalNavigation}
                className="flex min-w-0 items-center gap-2 px-2"
              >
                <Logo size="lg" />
                <BetaBadge label={t("sidebar.betaLabel")} className="shrink-0" />
              </Link>
              <Button
                className="h-11 w-full justify-start gap-2.5 rounded-xl px-4 text-sm [@media(max-height:520px)]:h-8"
                onClick={() => {
                  handleInternalNavigation();
                  setCreateOpen(true);
                }}
              >
                <Plus aria-hidden={true} />
                {t("sidebar.createProject")}
              </Button>
              <SidebarCommerceCard
                expanded
                planTier={planTier}
                credits={userData?.credits}
                language={language}
                onOpen={handleOpenBilling}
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
                    className="flex h-11 w-11 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-accent/70 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <LogoIcon size="lg" />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right">{t("sidebar.home")}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => {
                      handleInternalNavigation();
                      setCreateOpen(true);
                    }}
                    aria-label={t("sidebar.createProject")}
                    className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Plus size={18} aria-hidden={true} />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right">{t("sidebar.createProject")}</TooltipContent>
              </Tooltip>
              <SidebarCommerceCard
                expanded={false}
                planTier={planTier}
                credits={userData?.credits}
                language={language}
                onOpen={handleOpenBilling}
              />
            </div>
          )}
        </div>

        <nav
          data-sidebar-region="nav"
          className={cn(
            "min-h-0 flex-1 overflow-y-auto p-3 [@media(max-height:520px)]:p-1.5",
            isExpanded ? "space-y-1.5" : "flex flex-col items-center gap-1.5",
            mobile && "px-1",
          )}
        >
          {isExpanded && !mobile ? (
            <p className="px-3 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/75">
              {t("sidebar.navigation")}
            </p>
          ) : null}
          {navItems.map((item) => {
            const isExternal = item.external === true;
            const isActive =
              !isExternal &&
              (item.href === ROUTES.HOME
                ? location.pathname === item.href
                : location.pathname.startsWith(item.href));
            const navClassName = cn(
              "flex items-center rounded-xl border text-sm font-medium transition-colors",
              isExpanded ? "gap-3 px-3 py-2.5" : "h-11 w-11 justify-center",
              isActive
                ? "border-border bg-accent text-foreground"
                : "border-transparent text-muted-foreground hover:bg-accent/70 hover:text-foreground",
            );
            const navContent = (
              <>
                <item.icon size={17} className="shrink-0" aria-hidden={true} />
                {isExpanded ? <span className="truncate">{item.title}</span> : null}
              </>
            );

            if (isExpanded) {
              return isExternal ? (
                <a
                  key={item.href}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={navClassName}
                >
                  {navContent}
                </a>
              ) : (
                <Link
                  key={item.href}
                  to={item.href}
                  state={navigationState}
                  onClick={handleInternalNavigation}
                  className={navClassName}
                >
                  {navContent}
                </Link>
              );
            }

            return (
              <Tooltip key={item.href}>
                <TooltipTrigger asChild>
                  {isExternal ? (
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={item.title}
                      className={navClassName}
                    >
                      {navContent}
                    </a>
                  ) : (
                    <Link
                      to={item.href}
                      state={navigationState}
                      onClick={handleInternalNavigation}
                      aria-label={item.title}
                      className={navClassName}
                    >
                      {navContent}
                    </Link>
                  )}
                </TooltipTrigger>
                <TooltipContent side="right">{item.title}</TooltipContent>
              </Tooltip>
            );
          })}
        </nav>

        <div
          data-sidebar-region="footer"
          className={cn(
            "shrink-0 border-t border-border/70 p-3 [@media(max-height:520px)]:p-1.5",
            isExpanded
              ? "space-y-2 [@media(max-height:520px)]:space-y-1"
              : "flex flex-col items-center gap-1.5",
            mobile && "px-1",
          )}
        >
          <SidebarInviteCta expanded={isExpanded} onOpen={handleOpenReferral} />
          <SidebarAccountMenu
            expanded={isExpanded}
            mobile={mobile}
            userInitials={userInitials}
            userName={session?.user.name}
            userEmail={session?.user.email}
            planTier={badgeTier}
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
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Sidebar size={18} aria-hidden={true} />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">{t("sidebar.expand")}</TooltipContent>
            </Tooltip>
          ) : null}
        </div>
      </aside>
      <CreateProjectDialog open={createOpen} onOpenChange={setCreateOpen} />
    </TooltipProvider>
  );
}
