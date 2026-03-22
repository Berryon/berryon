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
  const [isExpanded, setIsExpanded] = useState(true);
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
          "flex h-full flex-col border-r border-white/10 bg-background transition-all duration-200",
          isExpanded ? "w-64" : "w-20",
          mobile && "w-full rounded-none border-0 bg-transparent backdrop-blur-none",
        )}
      >
        <div
          className={cn(
            "flex h-16 items-center border-b border-white/10 px-4",
            !isExpanded && "justify-center px-0",
            mobile && "px-0",
          )}
        >
          {isExpanded ? (
            <Logo className="px-1" />
          ) : (
            <Link to={ROUTES.HOME} className="flex h-full w-full items-center justify-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 text-sm font-semibold">
                B
              </div>
            </Link>
          )}
        </div>

        <nav
          className={cn(
            "flex-1 p-3",
            isExpanded ? "space-y-1.5" : "flex flex-col items-center gap-1.5",
            mobile && "px-0",
          )}
        >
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
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground",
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
                      "mx-auto flex h-11 w-11 items-center justify-center rounded-lg transition-colors",
                      isActive
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground",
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
          <div className="border-t border-white/10 p-3">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsExpanded(!isExpanded)}
                  className={cn(
                    "mx-auto h-10 w-10 rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground",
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
