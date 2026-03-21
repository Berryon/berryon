import { FeedbackDialog } from "@/components/common/feedback-dialog";
import { LanguageSwitcher } from "@/components/common/language-switcher";
import { ThemeToggle } from "@/components/common/theme-toggle";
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
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { formatCount } from "@/i18n/format";
import { api } from "@/lib/api";
import { authClient, useSession } from "@/lib/auth-client";
import { ROUTES, getSettingsRoute } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { CreditCard, GearSix, Lightning, List, ShieldCheck, SignOut } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AppSidebar } from "./app-sidebar";

export function AppHeader() {
  const { data: session } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation(["common", "app", "public"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";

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
  const sectionTitle =
    location.pathname === ROUTES.HOME
      ? t("app:sidebar.home")
      : location.pathname.startsWith(ROUTES.PROJECTS)
        ? t("app:sidebar.projects")
        : location.pathname.startsWith(ROUTES.SETTINGS)
          ? t("app:header.settings")
          : "Berryon";

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-card/70 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-5">
        <Sheet>
          <SheetTrigger asChild className="lg:hidden">
            <Button
              variant="ghost"
              size="icon"
              className="h-10 w-10 rounded-xl text-muted-foreground hover:bg-white/5 hover:text-foreground"
            >
              <List className="h-5 w-5" />
              <span className="sr-only">{t("public:header.openMenu")}</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 border-white/10 bg-card/95 p-4">
            <AppSidebar mobile />
          </SheetContent>
        </Sheet>

        <div className="flex items-center gap-2.5">
          <div className="hidden h-8 w-8 items-center justify-center rounded-md border border-white/15 bg-white/5 text-xs font-semibold tracking-[0.18em] sm:flex">
            B
          </div>
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-muted-foreground">
              Workspace
            </p>
            <p className="text-sm font-medium text-foreground">{sectionTitle}</p>
          </div>
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-2 sm:gap-2.5">
          <div className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-sm sm:flex">
            <Lightning className="h-3.5 w-3.5 text-yellow-500" />
            <span className="font-medium">
              {userData?.credits == null ? "..." : formatCount(userData.credits, language)}
            </span>
          </div>

          <LanguageSwitcher />
          <FeedbackDialog />
          <ThemeToggle />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className="relative h-10 w-10 rounded-full border border-white/10 bg-white/5 p-0 hover:bg-white/10"
              >
                <Avatar className="h-9 w-9">
                  <AvatarFallback className="bg-transparent text-sm text-foreground">
                    {userInitials}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-56 border-white/10 bg-popover/95 shadow-[0_16px_36px_rgba(0,0,0,0.5)] backdrop-blur-xl"
            >
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium">{session?.user.name}</p>
                  <p className="text-xs text-muted-foreground">{session?.user.email}</p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />

              {/* Credits - Mobile */}
              <div className="flex items-center gap-2 px-2 py-1.5 sm:hidden">
                <Lightning className="h-4 w-4 text-yellow-500" />
                <span className="text-sm font-medium">
                  {userData?.credits == null
                    ? "..."
                    : t("app:header.credits", {
                        count: formatCount(userData.credits, language),
                      })}
                </span>
              </div>
              <DropdownMenuSeparator className="sm:hidden" />

              <DropdownMenuItem asChild>
                <Link to={ROUTES.SETTINGS}>
                  <GearSix className="mr-2 h-4 w-4" />
                  {t("app:header.settings")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to={getSettingsRoute("billing")}>
                  <CreditCard className="mr-2 h-4 w-4" />
                  {t("app:header.billing")}
                </Link>
              </DropdownMenuItem>
              {adminData?.isAdmin && (
                <DropdownMenuItem asChild>
                  <Link to={ROUTES.ADMIN}>
                    <ShieldCheck className="mr-2 h-4 w-4" />
                    {t("app:header.admin")}
                  </Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleSignOut}
                className={cn("focus:bg-white/10 focus:text-foreground")}
              >
                <SignOut className="mr-2 h-4 w-4" />
                {t("app:header.signOut")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
