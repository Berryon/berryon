import { FeedbackDialog } from "@/components/common/feedback-dialog";
import { LanguageSwitcher } from "@/components/common/language-switcher";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCount } from "@/i18n/format";
import { api } from "@/lib/api";
import { authClient, useSession } from "@/lib/auth-client";
import { ROUTES, getSettingsRoute } from "@/lib/routes";
import { cn } from "@/lib/utils";
import {
  CreditCard,
  GearSix,
  House,
  Kanban,
  Lightning,
  Plus,
  ShieldCheck,
  Sidebar,
  SidebarSimple,
  SignOut,
} from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

interface AppSidebarProps {
  mobile?: boolean;
}

export function AppSidebar({ mobile = false }: AppSidebarProps) {
  const { data: session } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [isExpanded, setIsExpanded] = useState(true);
  const { t, i18n } = useTranslation(["app", "common"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const navigationLabel = language === "zh-CN" ? "导航" : "Navigation";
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
      title: t("header.settings"),
      href: ROUTES.SETTINGS,
      icon: GearSix,
    },
  ];

  return (
    <TooltipProvider delayDuration={0}>
      <aside
        className={cn(
          "flex h-full flex-col border-r border-border/70 bg-transparent transition-all duration-200",
          isExpanded ? "w-64" : "w-20",
          mobile && "w-full rounded-[24px] border border-border/70 bg-card/96 shadow-none backdrop-blur-none",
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
                <div className="px-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-border/80 bg-secondary/60 text-sm font-semibold text-foreground">
                    B
                  </div>
                </div>

                <Link to={ROUTES.HOME}>
                  <Button className="h-11 w-full justify-start gap-2.5 rounded-2xl px-4 text-sm">
                    <Plus className="h-4 w-4" />
                    {language === "zh-CN" ? "新建项目" : "Create New Project"}
                  </Button>
                </Link>
              </div>

              <div className="rounded-2xl border border-border/70 bg-secondary/45 px-3 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/75">
                  {language === "zh-CN" ? "Credits" : "Credits"}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <Lightning className="h-4 w-4 text-yellow-500" />
                  <span className="text-lg font-semibold text-foreground">
                    {userData?.credits == null ? "..." : formatCount(userData.credits, language)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <Link to={ROUTES.HOME} className="flex h-full w-full items-center justify-center">
              <div className="flex h-10 w-10 items-center justify-center text-sm font-semibold">
                B
              </div>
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
              {navigationLabel}
            </p>
          ) : null}
          {navItems.map((item) => {
            const isActive =
              item.href === ROUTES.HOME
                ? location.pathname === item.href
                : location.pathname.startsWith(item.href);

            if (isExpanded) {
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl border px-3 py-3 text-sm font-medium transition-colors",
                    isActive
                      ? "border-border bg-accent text-foreground"
                      : "border-transparent text-muted-foreground hover:bg-accent/70 hover:text-foreground",
                  )}
                >
                  <item.icon className="h-4 w-4 flex-shrink-0" />
                  <span className="truncate">{item.title}</span>
                </Link>
              );
            }

            return (
              <Tooltip key={item.href}>
                <TooltipTrigger asChild>
                  <Link
                    to={item.href}
                    className={cn(
                      "mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border transition-colors",
                      isActive
                        ? "border-border bg-accent text-foreground"
                        : "border-transparent text-muted-foreground hover:bg-accent/70 hover:text-foreground",
                    )}
                  >
                    <item.icon className="h-4 w-4" />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right">{item.title}</TooltipContent>
              </Tooltip>
            );
          })}
        </nav>

        {!mobile && (
          <div className="mt-auto border-t border-border/70 p-3">
            {isExpanded ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <LanguageSwitcher />
                  <FeedbackDialog />
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition-colors hover:bg-accent/55"
                    >
                      <Avatar className="h-10 w-10 border border-border/80 bg-secondary/70">
                        <AvatarFallback className="bg-transparent text-sm font-medium text-foreground">
                          {userInitials}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">
                          {session?.user.name ?? "Berryon"}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {session?.user.email}
                        </p>
                      </div>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuLabel className="font-normal">
                      <div className="flex flex-col space-y-1">
                        <p className="text-sm font-medium">{session?.user.name}</p>
                        <p className="text-xs text-muted-foreground">{session?.user.email}</p>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link to={ROUTES.SETTINGS}>
                        <GearSix className="mr-2 h-4 w-4" />
                        {t("header.settings")}
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to={getSettingsRoute("billing")}>
                        <CreditCard className="mr-2 h-4 w-4" />
                        {t("header.billing")}
                      </Link>
                    </DropdownMenuItem>
                    {adminData?.isAdmin && (
                      <DropdownMenuItem asChild>
                        <Link to={ROUTES.ADMIN}>
                          <ShieldCheck className="mr-2 h-4 w-4" />
                          {t("header.admin")}
                        </Link>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleSignOut}>
                      <SignOut className="mr-2 h-4 w-4" />
                      {t("header.signOut")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setIsExpanded(!isExpanded)}
                      className={cn(
                        "mx-auto h-10 w-10 rounded-2xl text-muted-foreground hover:bg-accent/70 hover:text-foreground",
                        isExpanded && "w-full justify-start gap-3 px-3",
                      )}
                    >
                      <SidebarSimple className="h-4 w-4 flex-shrink-0" />
                      <span className="text-sm">{t("sidebar.collapse")}</span>
                    </Button>
                  </TooltipTrigger>
                </Tooltip>
              </div>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setIsExpanded(!isExpanded)}
                    className="mx-auto h-10 w-10 rounded-2xl text-muted-foreground hover:bg-accent/70 hover:text-foreground"
                  >
                    <Sidebar className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">{t("sidebar.expand")}</TooltipContent>
              </Tooltip>
            )}
          </div>
        )}
      </aside>
    </TooltipProvider>
  );
}
