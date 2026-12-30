import {
  ChatDots,
  CreditCard,
  FileText,
  GearSix,
  Lightning,
  List,
  LockKey,
  SignOut,
} from "@phosphor-icons/react";
import { formatBalanceUsd } from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { LanguageSwitcher } from "@/components/common/language-switcher";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { env } from "@/env";
import { useUserMe } from "@/hooks/use-user-me";
import { useSession } from "@/lib/auth-client";
import { FEEDBACK_ISSUES_URL } from "@/lib/community-link";
import { getAccountInitials, useDesktopAccount } from "@/lib/desktop-account";
import { ROUTES } from "@/lib/routes";
import { signOutAccount } from "@/lib/sign-out";
import { cn } from "@/lib/utils";
import { siteUrl } from "@/site/lib/routes";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import { AppSidebar } from "./app-sidebar";

const MARKETING_PRIVACY_URL = siteUrl("/privacy");
const MARKETING_TERMS_URL = siteUrl("/terms");

interface AppHeaderProps {
  onOpenFeedback: () => void;
  selfHostMode?: boolean;
}

export function AppHeader({
  onOpenFeedback,
  selfHostMode = env.VITE_SELF_HOST_MODE,
}: AppHeaderProps) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const signingOutRef = useRef(false);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const sidebarFocusHandoffRef = useRef(false);
  const { t } = useTranslation(["common", "app", "public"]);

  const { data: userData } = useUserMe();

  const { openSettingsModal } = useSettingsModal();

  const handleSignOut = async () => {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    setSigningOut(true);
    const signedOut = await signOutAccount(queryClient);
    signingOutRef.current = false;
    setSigningOut(false);
    if (!signedOut) {
      toast.error(t("app:header.signOutFailed"));
      return;
    }
    navigate(ROUTES.LOGIN);
  };

  const handleMobileMenuOpenChange = (open: boolean) => {
    if (open) sidebarFocusHandoffRef.current = false;
    setMobileMenuOpen(open);
  };

  const handleMobileSidebarRequestClose = () => {
    setMobileMenuOpen(false);
  };

  const handleMobileSidebarModalHandoff = () => {
    sidebarFocusHandoffRef.current = true;
  };

  const handleMobileSheetCloseAutoFocus = (event: Event) => {
    if (sidebarFocusHandoffRef.current) {
      event.preventDefault();
      sidebarFocusHandoffRef.current = false;
      return;
    }

    event.preventDefault();
    mobileMenuTriggerRef.current?.focus();
  };

  useEffect(() => {
    const navigationState = location.state as { restoreMobileMenuFocus?: boolean } | null;
    if (!navigationState?.restoreMobileMenuFocus) return;

    mobileMenuTriggerRef.current?.focus();
    navigate(`${location.pathname}${location.search}${location.hash}`, {
      replace: true,
      state: null,
    });
  }, [location.hash, location.pathname, location.search, location.state, navigate]);

  const desktopAccount = useDesktopAccount();
  const user = desktopAccount?.user ?? session?.user;
  const userInitials = desktopAccount?.user
    ? getAccountInitials(desktopAccount.user)
    : session?.user.name
        ?.split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2) || "U";
  const desktopCloud = desktopAccount?.aiSource === "cloud";
  const billingEnabled = !selfHostMode;
  const balanceLabel =
    userData?.balanceMicroUsd == null ? "..." : formatBalanceUsd(userData.balanceMicroUsd);

  return (
    <header className="sticky top-0 z-40 lg:hidden">
      <div className="flex min-h-14 items-center gap-3 rounded-[22px] border border-border/80 bg-card/95 px-3 py-2 shadow-[0_8px_20px_rgba(0,0,0,0.18)]">
        <Sheet open={mobileMenuOpen} onOpenChange={handleMobileMenuOpenChange}>
          <SheetTrigger asChild className="lg:hidden">
            <Button
              ref={mobileMenuTriggerRef}
              variant="ghost"
              size="icon"
              className="h-10 w-10 rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <List className="h-5 w-5" />
              <span className="sr-only">{t("public:header.openMenu")}</span>
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            onCloseAutoFocus={handleMobileSheetCloseAutoFocus}
            className="w-72 border-white/[0.06] bg-background p-0"
          >
            <SheetTitle className="sr-only">{t("app:sidebar.mobileMenuTitle")}</SheetTitle>
            <SheetDescription className="sr-only">
              {t("app:sidebar.mobileMenuDescription")}
            </SheetDescription>
            <AppSidebar
              mobile
              selfHostMode={selfHostMode}
              onOpenFeedback={onOpenFeedback}
              onBeforeModalAction={handleMobileSidebarModalHandoff}
              onRequestClose={handleMobileSidebarRequestClose}
            />
          </SheetContent>
        </Sheet>

        <div className="flex-1" />

        <div className="flex items-center gap-2 sm:gap-2.5">
          {billingEnabled ? (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => openRechargeDialog()}
                    aria-label={t("app:sidebar.addBalance")}
                    className="hidden items-center gap-1.5 rounded-full bg-secondary/70 px-3 py-2 text-sm transition-colors hover:bg-accent sm:flex"
                  >
                    <Lightning className="h-4 w-4 text-primary" />
                    <span className="font-medium tabular-nums">{balanceLabel}</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent>{t("app:header.balanceHint")}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : null}

          <LanguageSwitcher />
          {selfHostMode ? (
            <Button asChild variant="ghost" size="icon" className="h-9 w-9">
              <a
                href={FEEDBACK_ISSUES_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t("common:feedback.send")}
                title={t("common:feedback.send")}
              >
                <ChatDots aria-hidden={true} />
              </a>
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              onClick={onOpenFeedback}
              aria-label={t("common:feedback.send")}
              title={t("common:feedback.send")}
              className="h-9 w-9"
            >
              <ChatDots aria-hidden={true} />
            </Button>
          )}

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
                    <p className="truncate text-sm font-medium">{user?.name}</p>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />

              {/* Balance - Mobile */}
              {billingEnabled ? (
                <>
                  <div className="flex items-center gap-2 px-2 py-1.5 sm:hidden">
                    <Lightning className="h-4 w-4 text-primary" />
                    <span className="text-sm font-medium tabular-nums">
                      {t("app:header.balance", { amount: balanceLabel })}
                    </span>
                  </div>
                  <DropdownMenuSeparator className="sm:hidden" />
                </>
              ) : null}

              {desktopCloud ? (
                <DropdownMenuItem onClick={() => openSettingsModal("billing")}>
                  <Lightning className="mr-2 h-4 w-4" />
                  {t("app:sidebar.balance")}
                  <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                    {desktopAccount.balanceMicroUsd === null
                      ? t("app:sidebar.balanceUnknown")
                      : formatBalanceUsd(desktopAccount.balanceMicroUsd)}
                  </span>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onClick={() => openSettingsModal()}>
                <GearSix className="mr-2 h-4 w-4" />
                {t("app:header.settings")}
              </DropdownMenuItem>
              {billingEnabled ? (
                <DropdownMenuItem onClick={() => openSettingsModal("billing")}>
                  <CreditCard className="mr-2 h-4 w-4" />
                  {t("app:header.billing")}
                </DropdownMenuItem>
              ) : null}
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
              {!env.VITE_DESKTOP_MODE && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleSignOut}
                    disabled={signingOut}
                    className={cn("focus:bg-accent focus:text-foreground")}
                  >
                    <SignOut className="mr-2 h-4 w-4" />
                    {t("app:header.signOut")}
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
