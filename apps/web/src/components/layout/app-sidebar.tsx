import { FeedbackDialog } from "@/components/common/feedback-dialog";
import { Logo, LogoIcon } from "@/components/common/logo";
import { SidebarCommunityLink } from "@/components/layout/sidebar-community-link";
import { SidebarUserMenu } from "@/components/layout/sidebar-user-menu";
import { useSettingsModal } from "@/components/settings/settings-context";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { env } from "@/env";
import { useChangelogUnread } from "@/hooks/use-changelog-unread";
import { formatCount } from "@/i18n/format";
import { api } from "@/lib/api";
import { authClient, useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useAssetStore } from "@/stores/use-asset-store";
import { useRechargeStore } from "@/stores/use-recharge-store";
import {
  ChatDots,
  FolderSimple,
  GearSix,
  Gift,
  House,
  Kanban,
  Lightning,
  Megaphone,
  Plus,
  Sidebar,
  SidebarSimple,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";

interface AppSidebarProps {
  mobile?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}

export function AppSidebar({ mobile = false, expanded, onExpandedChange }: AppSidebarProps) {
  const { data: session } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [internalExpanded, setInternalExpanded] = useState(true);
  const isExpanded = expanded ?? internalExpanded;
  const setIsExpanded = onExpandedChange ?? setInternalExpanded;
  const { t, i18n } = useTranslation(["app", "common"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const { hasUnread: hasUnreadChangelog } = useChangelogUnread();
  const isAssetLibraryOpen = useAssetStore((state) => state.open && state.mode === "manage");
  const { data: userData } = useQuery({
    queryKey: ["user", "me"],
    queryFn: async () => {
      const response = await api.api.user.me.$get();
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || t("common:errors.userDataFailed"));
      }
      return json.data;
    },
  });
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
  const handleSignOut = async () => {
    await authClient.signOut();
    navigate(ROUTES.LOGIN);
  };
  const userInitials =
    session?.user.name
      ?.split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "U";
  const { openSettingsModal } = useSettingsModal();
  const openAssetLibrary = () => useAssetStore.getState().openDialog("manage");
  const navItems = [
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
      title: t("sidebar.assets"),
      action: openAssetLibrary,
      icon: FolderSimple,
      active: isAssetLibraryOpen,
    },
    {
      title: t("sidebar.changelog"),
      href: ROUTES.CHANGELOG,
      icon: Megaphone,
      showNew: hasUnreadChangelog,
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
                  <Link to={ROUTES.HOME}>
                    <Logo size="lg" />
                  </Link>
                  {env.VITE_BETA_MODE && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="rounded-full border border-border/60 bg-secondary/50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                          {t("sidebar.betaBadge")}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="right">{t("sidebar.betaTooltip")}</TooltipContent>
                    </Tooltip>
                  )}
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
                onClick={() => openSettingsModal("billing")}
                aria-label={t("sidebar.openBilling")}
                className="group w-full rounded-2xl border border-border/70 bg-secondary/45 px-3 py-3 text-left transition-[border-color,background-color,transform] duration-200 hover:border-border hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.99]"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/75">
                  {t("sidebar.credits")}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <Lightning className="h-4 w-4 text-yellow-500" />
                  <div className="min-w-0 flex-1">
                    <div className="text-lg font-semibold text-foreground">
                      {userData?.credits == null ? "..." : formatCount(userData.credits, language)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {t("header.dailyRemaining", {
                        n: formatCount(userData?.dailyBalance ?? 0, language),
                      })}
                      {" · "}
                      {t("header.permanentRemaining", {
                        n: formatCount(userData?.permanentBalance ?? 0, language),
                      })}
                    </div>
                  </div>
                </div>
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
            let routeActive = false;
            if (item.href === ROUTES.HOME) {
              routeActive = location.pathname === item.href;
            } else if (item.href !== undefined) {
              routeActive = location.pathname.startsWith(item.href);
            }
            const isActive = item.active ?? routeActive;

            if (isExpanded) {
              if (item.href === undefined) {
                return (
                  <button
                    key={item.title}
                    type="button"
                    onClick={item.action}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl border px-3 py-3 text-left text-sm font-medium transition-colors",
                      isActive
                        ? "border-border bg-accent text-foreground"
                        : "border-transparent text-muted-foreground hover:bg-accent/70 hover:text-foreground",
                      item.showNew && "relative",
                    )}
                  >
                    <item.icon className="h-4 w-4 flex-shrink-0" />
                    <span className="truncate">{item.title}</span>
                    {item.showNew && (
                      <span className="absolute right-3 top-2 rounded-full border border-yellow-500/35 bg-yellow-500/[0.10] px-1.5 py-0.5 text-[9px] font-semibold uppercase leading-none tracking-[0.12em] text-yellow-500">
                        NEW
                      </span>
                    )}
                  </button>
                );
              }

              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl border px-3 py-3 text-sm font-medium transition-colors",
                    isActive
                      ? "border-border bg-accent text-foreground"
                      : "border-transparent text-muted-foreground hover:bg-accent/70 hover:text-foreground",
                    item.showNew && "relative",
                  )}
                >
                  <item.icon className="h-4 w-4 flex-shrink-0" />
                  <span className="truncate">{item.title}</span>
                  {item.showNew && (
                    <span className="absolute right-3 top-2 rounded-full border border-yellow-500/35 bg-yellow-500/[0.10] px-1.5 py-0.5 text-[9px] font-semibold uppercase leading-none tracking-[0.12em] text-yellow-500">
                      NEW
                    </span>
                  )}
                </Link>
              );
            }

            return (
              <Tooltip key={item.href ?? item.title}>
                <TooltipTrigger asChild>
                  {item.href === undefined ? (
                    <button
                      type="button"
                      onClick={item.action}
                      className={cn(
                        "mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border transition-colors",
                        isActive
                          ? "border-border bg-accent text-foreground"
                          : "border-transparent text-muted-foreground hover:bg-accent/70 hover:text-foreground",
                        item.showNew && "relative",
                      )}
                    >
                      <item.icon className="h-4 w-4" />
                      {item.showNew && (
                        <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-yellow-500 ring-2 ring-background" />
                      )}
                    </button>
                  ) : (
                    <Link
                      to={item.href}
                      className={cn(
                        "mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border transition-colors",
                        isActive
                          ? "border-border bg-accent text-foreground"
                          : "border-transparent text-muted-foreground hover:bg-accent/70 hover:text-foreground",
                        item.showNew && "relative",
                      )}
                    >
                      <item.icon className="h-4 w-4" />
                      {item.showNew && (
                        <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-yellow-500 ring-2 ring-background" />
                      )}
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
                  onClick={() => useRechargeStore.getState().open()}
                  className="flex w-full items-center gap-3 rounded-2xl border border-yellow-500/30 bg-yellow-500/[0.04] px-3 py-3 text-sm font-medium text-foreground transition-colors hover:bg-yellow-500/[0.08]"
                >
                  <Lightning className="h-4 w-4 flex-shrink-0 text-yellow-500" weight="fill" />
                  <span className="truncate">{t("sidebar.buyCredits")}</span>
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
                      onClick={() => useRechargeStore.getState().open()}
                      className="flex h-11 w-11 items-center justify-center rounded-2xl border border-yellow-500/30 bg-yellow-500/[0.04] text-foreground transition-colors hover:bg-yellow-500/[0.08]"
                    >
                      <Lightning className="h-4 w-4 text-yellow-500" weight="fill" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right">{t("sidebar.buyCredits")}</TooltipContent>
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
