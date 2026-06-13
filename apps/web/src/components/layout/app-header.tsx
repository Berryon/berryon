import { FeedbackDialog } from "@/components/common/feedback-dialog";
import { LanguageSwitcher } from "@/components/common/language-switcher";
import { PlanBadge } from "@/components/layout/plan-badge";
import { useSettingsModal } from "@/components/settings/settings-context";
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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCount } from "@/i18n/format";
import { api } from "@/lib/api";
import { authClient, useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import {
  CreditCard,
  FileText,
  GearSix,
  Lightning,
  List,
  LockKey,
  ShieldCheck,
  SignOut,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { AppSidebar } from "./app-sidebar";

const MARKETING_PRIVACY_URL = "https://berryon.art/privacy";
const MARKETING_TERMS_URL = "https://berryon.art/terms";

export function AppHeader() {
  const { data: session } = useSession();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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
  const effectiveTier = userData?.plan?.effectiveTier ?? "free";

  return (
    <header className="sticky top-0 z-40 lg:hidden">
      <div className="flex min-h-14 items-center gap-3 rounded-[22px] border border-border/80 bg-card/95 px-3 py-2 shadow-[0_8px_20px_rgba(0,0,0,0.18)]">
        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetTrigger asChild className="lg:hidden">
            <Button
              variant="ghost"
              size="icon"
              className="h-10 w-10 rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <List className="h-5 w-5" />
              <span className="sr-only">{t("public:header.openMenu")}</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 border-border/70 bg-background/95 p-4">
            <AppSidebar mobile onRequestClose={() => setMobileMenuOpen(false)} />
          </SheetContent>
        </Sheet>

        <div className="flex-1" />

        <div className="flex items-center gap-2 sm:gap-2.5">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => openRechargeDialog()}
                  aria-label={t("app:sidebar.buyCredits")}
                  className="hidden items-center gap-1.5 rounded-full bg-secondary/70 px-3 py-2 text-sm transition-colors hover:bg-accent sm:flex"
                >
                  <Lightning className="h-4 w-4 text-primary" />
                  <span className="font-medium">
                    {userData?.credits == null ? "..." : formatCount(userData.credits, language)}
                  </span>
                </button>
              </TooltipTrigger>
              <TooltipContent>
                <div>
                  {t("app:header.dailyRemaining", {
                    n: formatCount(userData?.dailyBalance ?? 0, language),
                  })}
                </div>
                <div>
                  {t("app:header.subscriptionRemaining", {
                    n: formatCount(userData?.subscriptionBalance ?? 0, language),
                  })}
                </div>
                <div>
                  {t("app:header.permanentRemaining", {
                    n: formatCount(userData?.permanentBalance ?? 0, language),
                  })}
                </div>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>

          <LanguageSwitcher />
          <FeedbackDialog />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className="relative h-10 w-10 rounded-full border border-border/70 bg-secondary/65 p-0 hover:bg-accent"
              >
                <Avatar className="h-9 w-9">
                  <AvatarFallback className="bg-transparent text-sm font-medium text-foreground">
                    {userInitials}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 border-border/70 bg-popover/75">
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col space-y-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <p className="truncate text-sm font-medium">{session?.user.name}</p>
                    <PlanBadge tier={effectiveTier} className="shrink-0" />
                  </div>
                  <p className="text-xs text-muted-foreground">{session?.user.email}</p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />

              {/* Credits - Mobile */}
              <div className="flex flex-col gap-0.5 px-2 py-1.5 sm:hidden">
                <div className="flex items-center gap-2">
                  <Lightning className="h-4 w-4 text-primary" />
                  <span className="text-sm font-medium">
                    {userData?.credits == null
                      ? "..."
                      : t("app:header.credits", {
                          count: formatCount(userData.credits, language),
                        })}
                  </span>
                </div>
                <div className="pl-6 text-xs text-muted-foreground">
                  {t("app:header.dailyRemaining", {
                    n: formatCount(userData?.dailyBalance ?? 0, language),
                  })}
                  {" · "}
                  {t("app:header.subscriptionRemaining", {
                    n: formatCount(userData?.subscriptionBalance ?? 0, language),
                  })}
                  {" · "}
                  {t("app:header.permanentRemaining", {
                    n: formatCount(userData?.permanentBalance ?? 0, language),
                  })}
                </div>
              </div>
              <DropdownMenuSeparator className="sm:hidden" />

              <DropdownMenuItem onClick={() => openSettingsModal()}>
                <GearSix className="mr-2 h-4 w-4" />
                {t("app:header.settings")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openSettingsModal("billing")}>
                <CreditCard className="mr-2 h-4 w-4" />
                {t("app:header.billing")}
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
              <DropdownMenuItem asChild>
                <a href={MARKETING_PRIVACY_URL}>
                  <LockKey className="mr-2 h-4 w-4" />
                  {t("common:legal.privacy")}
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={MARKETING_TERMS_URL}>
                  <FileText className="mr-2 h-4 w-4" />
                  {t("common:legal.terms")}
                </a>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleSignOut}
                className={cn("focus:bg-accent focus:text-foreground")}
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
