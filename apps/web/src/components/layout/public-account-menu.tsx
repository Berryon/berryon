import { CaretDown, ClockCounterClockwise, GearSix, SignOut, Wallet } from "@phosphor-icons/react";
import { formatBalanceUsd } from "@repo/shared";
import { lazy, type ReactElement, type ReactNode, Suspense, useEffect, useState } from "react";
import { Link } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useUserMe } from "@/hooks/use-user-me";
import { authClient, useSession } from "@/lib/auth-client";
import { generationsPage } from "@/lib/generations-page";
import { queryClient } from "@/lib/query-client";
import { ROUTES } from "@/lib/routes";
import { accountCopy } from "@/site/data/locales/account";
import { componentCopy } from "@/site/data/locales/components";
import { getLocalizedPath, type MarketingLocale } from "@/site/lib/i18n";

// Keep modal/history dialogs out of every public marketing page's critical bundle.
const GenerationsDialog = lazy(() =>
  import("@/components/home-tools/generations-dialog").then((m) => ({
    default: m.GenerationsDialog,
  })),
);
const MarketingAuthModal = lazy(() =>
  import("@/site/components/marketing/MarketingAuthModal").then((m) => ({
    default: m.MarketingAuthModal,
  })),
);

function AccountPanel({
  title,
  mobile,
  trigger,
  children,
  open,
  onOpenChange,
}: {
  title: string;
  mobile: boolean;
  trigger: ReactElement;
  children: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (mobile)
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] overflow-y-auto rounded-t-3xl pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
          <SheetTitle className="mb-5">{title}</SheetTitle>
          <SheetDescription className="sr-only">{title}</SheetDescription>
          {children}
        </SheetContent>
      </Sheet>
    );
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={12}
        aria-label={title}
        className="w-80 max-w-[calc(100vw-2rem)] rounded-2xl border-border bg-popover p-5 shadow-xl"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

export function PublicAccountMenu({
  locale,
  languageSelect,
}: {
  locale: MarketingLocale;
  languageSelect?: ReactNode;
}) {
  const copy = accountCopy[locale];
  const { data: session, isPending, refetch } = useSession();
  const [hydrated, setHydrated] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [panel, setPanel] = useState<"account" | "balance" | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  useEffect(() => {
    setHydrated(true);
    const query = window.matchMedia("(max-width: 767px)");
    const update = () => setMobile(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const account = useUserMe({ enabled: hydrated, refetchOnWindowFocus: true }, queryClient);
  const user = account.data;
  const pricingPath = getLocalizedPath(ROUTES.PRICING, locale);
  const billingEnabled = user?.billingEnabled !== false;
  const balance = user?.balanceMicroUsd == null ? "—" : formatBalanceUsd(user.balanceMicroUsd);

  async function signOut() {
    setSigningOut(true);
    setSignOutError(false);
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error(result.error.message);
      await queryClient.cancelQueries();
      queryClient.clear();
      // A fresh document also clears task previews and unsaved personal state on this page.
      window.location.reload();
    } catch {
      setSignOutError(true);
      setSigningOut(false);
    }
  }

  const closePanel = () => setPanel(null);
  const accountError = account.isError ? (
    <div role="alert" className="mb-3 text-sm text-destructive">
      {copy.loadFailed}
      <Button
        variant="ghost"
        size="sm"
        disabled={account.isFetching}
        onClick={() => void account.refetch()}
      >
        {copy.retry}
      </Button>
    </div>
  ) : null;

  if (!hydrated || !session)
    return (
      <div className="flex items-center gap-2">
        {languageSelect}
        <Button
          variant="ghost"
          className="rounded-full px-3"
          disabled={!hydrated || isPending}
          onClick={() => setLoginOpen(true)}
        >
          {copy.signIn}
        </Button>
        {loginOpen ? (
          <Suspense fallback={null}>
            <MarketingAuthModal
              copy={componentCopy[locale].marketingToolRunner.auth}
              open={loginOpen}
              onOpenChange={setLoginOpen}
              onAuthenticated={async () => {
                await refetch();
                setLoginOpen(false);
              }}
            />
          </Suspense>
        ) : null}
      </div>
    );

  const initials = session.user.name?.trim().slice(0, 2).toUpperCase() || "B";
  const accountTrigger = (
    <button
      type="button"
      aria-label={copy.account}
      className="flex h-10 items-center gap-2 rounded-full border border-border bg-card p-1 transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring md:pr-2.5"
    >
      <span className="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-xs font-medium">
        {initials}
        {session.user.image ? (
          <CdnImage
            alt=""
            src={session.user.image}
            className="absolute inset-0 size-full object-cover"
          />
        ) : null}
      </span>
      <CaretDown aria-hidden className="hidden size-3 text-muted-foreground md:block" />
    </button>
  );

  return (
    <div className="flex items-center gap-2">
      <div className="hidden md:block">{languageSelect}</div>
      {billingEnabled ? (
        <AccountPanel
          title={copy.available}
          mobile={mobile}
          open={panel === "balance"}
          onOpenChange={(open) => setPanel(open ? "balance" : null)}
          trigger={
            <Button
              variant="outline"
              className="h-10 gap-1.5 rounded-full px-3 tabular-nums"
              aria-label={`${copy.available}: ${balance}`}
            >
              <Wallet aria-hidden className="size-4" />
              <span>{balance}</span>
              <span className="hidden lg:inline">{copy.balance}</span>
            </Button>
          }
        >
          <p className="text-sm text-muted-foreground">{copy.available}</p>
          <p className="mt-1 mb-4 text-3xl font-medium tracking-tight tabular-nums">{balance}</p>
          {accountError}
          <p className="my-4 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
            {copy.balanceNote}
          </p>
          <Button asChild className="w-full rounded-full">
            <Link onClick={closePanel} to={pricingPath}>
              {copy.addBalance}
            </Link>
          </Button>
        </AccountPanel>
      ) : null}
      <AccountPanel
        title={copy.account}
        mobile={mobile}
        open={panel === "account"}
        onOpenChange={(open) => setPanel(open ? "account" : null)}
        trigger={accountTrigger}
      >
        <div className="mb-4 min-w-0 border-b border-border pb-4">
          <div className="flex items-center gap-2">
            <p className="truncate font-medium">{session.user.name}</p>
          </div>
          <p className="mt-1 truncate text-xs text-muted-foreground">{session.user.email}</p>
        </div>
        {accountError}
        <div className="grid gap-1">
          {generationsPage ? (
            <Button variant="ghost" asChild className="justify-start">
              <Link onClick={closePanel} to={generationsPage.href}>
                <ClockCounterClockwise aria-hidden />
                {copy.history}
              </Link>
            </Button>
          ) : (
            <Button
              variant="ghost"
              className="justify-start"
              onClick={() => {
                closePanel();
                setHistoryOpen(true);
              }}
            >
              <ClockCounterClockwise aria-hidden />
              {copy.history}
            </Button>
          )}
          <Button variant="ghost" asChild className="justify-start">
            <Link onClick={closePanel} to={`${ROUTES.HOME}?tab=account`}>
              <GearSix aria-hidden />
              {copy.settings}
            </Link>
          </Button>
          {billingEnabled && user?.hasPurchased ? (
            <Button variant="ghost" asChild className="justify-start">
              <Link onClick={closePanel} to={`${ROUTES.HOME}?tab=billing`}>
                {copy.manage}
              </Link>
            </Button>
          ) : null}
          {billingEnabled ? (
            <Button asChild className="my-2 rounded-full">
              <Link onClick={closePanel} to={pricingPath}>
                {copy.addBalance}
              </Link>
            </Button>
          ) : null}
          {mobile && languageSelect ? (
            <div className="flex items-center justify-between border-t border-border py-3 text-sm">
              <span>{copy.language}</span>
              {languageSelect}
            </div>
          ) : null}
          <Button
            variant="ghost"
            disabled={signingOut}
            className="justify-start text-muted-foreground"
            onClick={() => void signOut()}
          >
            <SignOut aria-hidden />
            {copy.signOut}
          </Button>
          {signOutError ? (
            <p role="alert" className="text-sm text-destructive">
              {copy.signOutFailed}
            </p>
          ) : null}
        </div>
      </AccountPanel>
      {historyOpen ? (
        <Suspense fallback={null}>
          <GenerationsDialog locale={locale} open={historyOpen} onOpenChange={setHistoryOpen} />
        </Suspense>
      ) : null}
    </div>
  );
}
