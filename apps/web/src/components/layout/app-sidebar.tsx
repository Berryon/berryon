import { BetaBadge } from "@/components/common/beta-badge";
import { FeedbackDialog } from "@/components/common/feedback-dialog";
import { Logo, LogoIcon } from "@/components/common/logo";
import { SidebarCommunityLink } from "@/components/layout/sidebar-community-link";
import { SidebarUserMenu } from "@/components/layout/sidebar-user-menu";
import { useSettingsModal } from "@/components/settings/settings-context";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCount } from "@/i18n/format";
import { api } from "@/lib/api";
import { authClient, useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import { openSubscriptionDialog } from "@/stores/use-subscription-store";
import {
  ChatDots,
  Coins,
  FolderSimple,
  GearSix,
  Gift,
  House,
  ImageSquare,
  ImagesSquare,
  Kanban,
  Lightning,
  Megaphone,
  Plus,
  Sidebar,
  SidebarSimple,
} from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";

const MARKETING_CHANGELOG_URL = "https://berryon.art/changelog";

interface AppSidebarProps {
  mobile?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  onRequestClose?: () => void;
}

interface SidebarNavItem {
  title: string;
  href: string;
  icon: Icon;
  external?: boolean;
}

export function AppSidebar({
  mobile = false,
  expanded,
  onExpandedChange,
  onRequestClose,
}: AppSidebarProps) {
  const { data: session } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [internalExpanded, setInternalExpanded] = useState(true);
  const isExpanded = expanded ?? internalExpanded;
  const setIsExpanded = onExpandedChange ?? setInternalExpanded;
  const { t, i18n } = useTranslation(["app", "common"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const { openSettingsModal } = useSettingsModal();
  const { data: adminData } = useQuery({
    queryKey: ["admin", "check"],
    queryFn: async () => {
      const res = await api.api.admin.check.$get();
      const json = await res.json();
      if (!json.success) return { isAdmin: false };
      return json.data;
    },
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
  const handleSignOut = async () => {
    await authClient.signOut();
    navigate(ROUTES.LOGIN);
  };
  const handleOpenSubscription = () => {
    onRequestClose?.();
    openSubscriptionDialog();
  };
  const handleOpenRecharge = () => {
    onRequestClose?.();
    openRechargeDialog();
  };
  const handleOpenBilling = () => {
    onRequestClose?.();
    openSettingsModal("billing");
  };
  const userInitials =
    session?.user.name
      ?.split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "U";
  const effectiveTier = userData?.plan?.effectiveTier ?? "free";
  const hasActivePlan = effectiveTier !== "free";
  const totalCredits = userData?.credits ?? 0;
  const subscriptionBalance = userData?.subscriptionBalance ?? 0;
  const subscriptionMonthlyCredits = userData?.entitlements?.monthlyCredits ?? 0;
  const showSubscriptionProgress = hasActivePlan && subscriptionMonthlyCredits > 0;
  const subscriptionProgressPercent = showSubscriptionProgress
    ? Math.round(Math.min(1, Math.max(0, subscriptionBalance / subscriptionMonthlyCredits)) * 100)
    : 0;
  const subscriptionProgressWidth = `${subscriptionProgressPercent}%`;
  const creditsAmountLabel = t("sidebar.creditsAmount", {
    count: formatCount(totalCredits, language),
  });
  const subscriptionProgressLabel = t("sidebar.periodAllowancePercent", {
    percent: `${subscriptionProgressPercent}%`,
  });
  const subscriptionProgressRatioLabel = t("sidebar.periodAllowanceRatio", {
    remaining: formatCount(subscriptionBalance, language),
    total: formatCount(subscriptionMonthlyCredits, language),
  });
  const planActionLabel = t("sidebar.upgradeToPro");
  const navItems: SidebarNavItem[] = [
    {
      title: t("sidebar.home"),
      href: ROUTES.HOME,
      icon: House,
    },
    {
      title: t("sidebar.projects"),
      href: ROUTES.PROJECTS,
      icon: Kanban,
    },
    {
      title: t("sidebar.explore"),
      href: ROUTES.EXPLORE,
      icon: ImageSquare,
    },
    {
      title: t("sidebar.assets"),
      href: ROUTES.ASSETS,
      icon: FolderSimple,
    },
    {
      title: t("sidebar.moodboards"),
      href: ROUTES.MOODBOARDS,
      icon: ImagesSquare,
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
        className={cn(
          "flex h-full flex-col border-r border-border/70 bg-transparent transition-all duration-200",
          isExpanded ? "w-64" : "w-20",
          mobile && "w-full rounded-[24px] border border-border/70 bg-card/95 shadow-none",
        )}
      >
        <div
          className={cn(
            "border-b border-border/70 px-4 py-4",
            !isExpanded && "justify-center px-0",
            mobile && "px-0",
          )}
        >
          {isExpanded ? (
            <div className="w-full space-y-4 px-1">
              <div className="space-y-3">
                <div className="flex items-center justify-between px-2">
                  <Link to={ROUTES.HOME} className="flex min-w-0 items-center gap-2">
                    <Logo size="lg" />
                    <BetaBadge label={t("sidebar.betaLabel")} className="shrink-0" />
                  </Link>
                </div>

                <Link to={ROUTES.HOME} className="block">
                  <Button className="h-11 w-full justify-start gap-2.5 rounded-2xl px-4 text-sm">
                    <Plus className="h-4 w-4" />
                    {t("sidebar.createProject")}
                  </Button>
                </Link>
              </div>

              <button
                type="button"
                onClick={handleOpenBilling}
                aria-label={t("sidebar.creditsStatus")}
                className="group/credits w-full overflow-hidden rounded-2xl border border-border/70 bg-secondary/45 px-3 py-3 text-left transition-[border-color,background-color,transform] duration-200 hover:border-border hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.99]"
              >
                <div className="flex min-w-0 items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/75">
                  <Lightning className="h-3.5 w-3.5 text-primary" weight="fill" />
                  <span className="truncate">{t("sidebar.currentAvailable")}</span>
                </div>
                <div className="mt-3 truncate text-2xl font-semibold leading-none text-foreground">
                  {creditsAmountLabel}
                </div>
                {showSubscriptionProgress ? (
                  <div className="mt-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="truncate">{t("sidebar.periodAllowance")}</span>
                      <span className="shrink-0 tabular-nums">{subscriptionProgressLabel}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-primary/[0.10]">
                      <div
                        className="relative h-full rounded-full bg-primary/80 transition-[width] duration-500 after:absolute after:inset-0 after:-translate-x-full after:bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.70),transparent)] after:opacity-0 after:transition-[opacity,transform] after:duration-700 group-hover/credits:after:translate-x-full group-hover/credits:after:opacity-60"
                        style={{ width: subscriptionProgressWidth }}
                      />
                    </div>
                    <div className="truncate text-[11px] tabular-nums text-muted-foreground/75">
                      {subscriptionProgressRatioLabel}
                    </div>
                  </div>
                ) : null}
              </button>
            </div>
          ) : (
            <Link to={ROUTES.HOME} className="flex h-full w-full items-center justify-center">
              <LogoIcon size="lg" />
            </Link>
          )}
        </div>

        <nav
          className={cn(
            "flex-1 p-3 pt-4",
            isExpanded ? "space-y-1.5" : "flex flex-col items-center gap-1.5",
            mobile && "px-0",
          )}
        >
          {isExpanded && !mobile ? (
            <p className="px-3 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/75">
              {t("sidebar.navigation")}
            </p>
          ) : null}
          {navItems.map((item) => {
            const isExternal = item.external === true;
            let routeActive = false;
            if (!isExternal && item.href === ROUTES.HOME) {
              routeActive = location.pathname === item.href;
            } else if (!isExternal) {
              routeActive = location.pathname.startsWith(item.href);
            }
            const isActive = routeActive;

            if (isExpanded) {
              const navClassName = cn(
                "flex items-center gap-3 rounded-2xl border px-3 py-3 text-sm font-medium transition-colors",
                isActive
                  ? "border-border bg-accent text-foreground"
                  : "border-transparent text-muted-foreground hover:bg-accent/70 hover:text-foreground",
              );

              if (isExternal) {
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={navClassName}
                  >
                    <item.icon className="h-4 w-4 flex-shrink-0" />
                    <span className="truncate">{item.title}</span>
                  </a>
                );
              }

              return (
                <Link key={item.href} to={item.href} className={navClassName}>
                  <item.icon className="h-4 w-4 flex-shrink-0" />
                  <span className="truncate">{item.title}</span>
                </Link>
              );
            }

            const collapsedClassName = cn(
              "mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border transition-colors",
              isActive
                ? "border-border bg-accent text-foreground"
                : "border-transparent text-muted-foreground hover:bg-accent/70 hover:text-foreground",
            );

            return (
              <Tooltip key={item.href}>
                <TooltipTrigger asChild>
                  {isExternal ? (
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={collapsedClassName}
                    >
                      <item.icon className="h-4 w-4" />
                    </a>
                  ) : (
                    <Link to={item.href} className={collapsedClassName}>
                      <item.icon className="h-4 w-4" />
                    </Link>
                  )}
                </TooltipTrigger>
                <TooltipContent side="right">{item.title}</TooltipContent>
              </Tooltip>
            );
          })}
        </nav>

        {!mobile && (
          <div className="mt-auto border-t border-border/70 p-3">
            {isExpanded ? (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={handleOpenRecharge}
                  className="flex w-full items-center gap-3 rounded-2xl border border-primary/30 bg-primary/[0.04] px-3 py-3 text-sm font-medium text-foreground transition-colors hover:bg-primary/[0.08]"
                >
                  <Coins className="h-4 w-4 flex-shrink-0 text-primary" weight="fill" />
                  <span className="truncate">{t("sidebar.buyCredits")}</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenSubscription}
                  className="flex w-full items-center gap-3 rounded-2xl border border-border/70 px-3 py-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground"
                >
                  <Lightning className="h-4 w-4 flex-shrink-0 text-primary" weight="fill" />
                  <span className="truncate">{planActionLabel}</span>
                </button>

                <FeedbackDialog
                  trigger={
                    <span className="flex w-full items-center gap-3 rounded-2xl border border-transparent px-3 py-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground">
                      <ChatDots className="h-4 w-4 flex-shrink-0" />
                      <span className="truncate">{t("sidebar.feedback")}</span>
                    </span>
                  }
                />
                <SidebarCommunityLink />
                <button
                  type="button"
                  onClick={() => openSettingsModal("referral")}
                  className="flex w-full items-center gap-3 rounded-2xl border border-transparent px-3 py-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground"
                >
                  <Gift className="h-4 w-4 flex-shrink-0" />
                  <span className="truncate">{t("sidebar.inviteAndEarn")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openSettingsModal()}
                  className="flex w-full items-center gap-3 rounded-2xl border border-transparent px-3 py-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground"
                >
                  <GearSix className="h-4 w-4 flex-shrink-0" />
                  <span className="truncate">{t("sidebar.settings")}</span>
                </button>

                <SidebarUserMenu
                  expanded
                  userInitials={userInitials}
                  userName={session?.user.name}
                  userEmail={session?.user.email}
                  planTier={effectiveTier}
                  isAdmin={adminData?.isAdmin}
                  onSignOut={handleSignOut}
                />

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setIsExpanded(!isExpanded)}
                      className="w-full justify-start gap-3 rounded-2xl px-3 text-muted-foreground hover:bg-accent/70 hover:text-foreground"
                    >
                      <SidebarSimple className="h-4 w-4 flex-shrink-0" />
                      <span className="text-sm">{t("sidebar.collapse")}</span>
                    </Button>
                  </TooltipTrigger>
                </Tooltip>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={handleOpenRecharge}
                      aria-label={t("sidebar.buyCredits")}
                      className="flex h-11 w-11 items-center justify-center rounded-2xl border border-primary/30 bg-primary/[0.04] text-foreground transition-colors hover:bg-primary/[0.08]"
                    >
                      <Coins className="h-4 w-4 text-primary" weight="fill" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right">{t("sidebar.buyCredits")}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={handleOpenSubscription}
                      aria-label={planActionLabel}
                      className="flex h-11 w-11 items-center justify-center rounded-2xl border border-transparent text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground"
                    >
                      <Lightning className="h-4 w-4 text-primary" weight="fill" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right">{planActionLabel}</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <FeedbackDialog
                      trigger={
                        <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-transparent text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground">
                          <ChatDots className="h-4 w-4" />
                        </span>
                      }
                    />
                  </TooltipTrigger>
                  <TooltipContent side="right">{t("sidebar.feedback")}</TooltipContent>
                </Tooltip>
                <SidebarCommunityLink collapsed />
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => openSettingsModal("referral")}
                      className="flex h-11 w-11 items-center justify-center rounded-2xl border border-transparent text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground"
                    >
                      <Gift className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right">{t("sidebar.inviteAndEarn")}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => openSettingsModal()}
                      className="flex h-11 w-11 items-center justify-center rounded-2xl border border-transparent text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground"
                    >
                      <GearSix className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right">{t("sidebar.settings")}</TooltipContent>
                </Tooltip>

                <SidebarUserMenu
                  expanded={false}
                  userInitials={userInitials}
                  userName={session?.user.name}
                  userEmail={session?.user.email}
                  planTier={effectiveTier}
                  isAdmin={adminData?.isAdmin}
                  onSignOut={handleSignOut}
                />

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setIsExpanded(!isExpanded)}
                      className="h-10 w-10 rounded-2xl text-muted-foreground hover:bg-accent/70 hover:text-foreground"
                    >
                      <Sidebar className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right">{t("sidebar.expand")}</TooltipContent>
                </Tooltip>
              </div>
            )}
          </div>
        )}
      </aside>
    </TooltipProvider>
  );
}
