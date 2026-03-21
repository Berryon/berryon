import { Logo } from "@/components/common/logo";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { GearSix, House, Kanban, Sidebar, SidebarSimple } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";

interface AppSidebarProps {
  mobile?: boolean;
}

export function AppSidebar({ mobile = false }: AppSidebarProps) {
  const location = useLocation();
  const [isExpanded, setIsExpanded] = useState(mobile);
  const { t } = useTranslation("app");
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
          "flex h-full flex-col rounded-2xl border border-white/10 bg-card/70 backdrop-blur-xl transition-all duration-200",
          isExpanded ? "w-56" : "w-16",
          mobile && "w-full rounded-none border-0 bg-transparent backdrop-blur-none",
        )}
      >
        <div
          className={cn("flex h-14 items-center border-b border-white/10 px-3", mobile && "px-0")}
        >
          {isExpanded ? (
            <Logo className="px-1" />
          ) : (
            <Link to={ROUTES.HOME} className="flex h-full w-full items-center justify-center">
              <div className="flex h-8 w-8 items-center justify-center rounded-md border border-white/20 bg-white/5 text-xs font-semibold tracking-[0.18em]">
                B
              </div>
            </Link>
          )}
        </div>

        <nav className={cn("flex-1 space-y-1 p-2", mobile && "px-0")}>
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
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-white/10 text-foreground"
                      : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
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
                      "flex h-11 w-11 items-center justify-center rounded-xl transition-colors",
                      isActive
                        ? "bg-white/10 text-foreground"
                        : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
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
          <div className="border-t border-white/10 p-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsExpanded(!isExpanded)}
                  className={cn(
                    "h-11 w-11 rounded-xl text-muted-foreground hover:bg-white/5 hover:text-foreground",
                    isExpanded && "w-full justify-start gap-3 px-3",
                  )}
                >
                  {isExpanded ? (
                    <>
                      <SidebarSimple className="h-4 w-4 flex-shrink-0" />
                      <span className="text-sm">{t("sidebar.collapse")}</span>
                    </>
                  ) : (
                    <Sidebar className="h-4 w-4" />
                  )}
                </Button>
              </TooltipTrigger>
              {!isExpanded && <TooltipContent side="right">{t("sidebar.expand")}</TooltipContent>}
            </Tooltip>
          </div>
        )}
      </aside>
    </TooltipProvider>
  );
}
