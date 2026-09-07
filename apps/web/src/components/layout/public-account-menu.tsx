import {
  CaretDown,
  ClockCounterClockwise,
  Coins,
  GearSix,
  SignOut,
  X,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { type ReactElement, type ReactNode, useEffect, useState } from "react";
import { Link } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PlanBadge } from "@/components/layout/plan-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { api, unwrap } from "@/lib/api";
import { authClient, useSession } from "@/lib/auth-client";
import { queryClient } from "@/lib/query-client";
import { ROUTES } from "@/lib/routes";
import { MarketingAuthModal } from "../../../marketing/components/marketing/MarketingAuthModal";
import { MarketingToolHistory } from "../../../marketing/components/marketing/MarketingToolHistory";
import { accountCopy } from "../../../marketing/data/locales/account";
import { componentCopy } from "../../../marketing/data/locales/components";
import { getLocalizedPath, type MarketingLocale } from "../../../marketing/lib/i18n";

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
  const [panel, setPanel] = useState<"account" | "credits" | null>(null);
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
  const account = useQuery(
    {
      queryKey: ["user", "me", session?.user.id],
      queryFn: () => unwrap(api.api.user.me.$get()),
      enabled: hydrated && Boolean(session?.user.id),
      refetchOnWindowFocus: true,
    },
    queryClient,
  );
  const user = account.data?.id === session?.user.id ? account.data : undefined;
  const tier = user?.plan.effectiveTier;
  const pricingPath = getLocalizedPath(ROUTES.PRICING, locale);
  const number = (value?: number) =>
    value == null ? "—" : new Intl.NumberFormat(locale).format(value);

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
        <Button asChild className="hidden rounded-full sm:inline-flex">
          <Link to={ROUTES.HOME}>{copy.canvas}</Link>
        </Button>
        {loginOpen ? (
          <MarketingAuthModal
            copy={componentCopy[locale].marketingToolRunner.auth}
            open={loginOpen}
            onOpenChange={setLoginOpen}
            onAuthenticated={async () => {
              await refetch();
              setLoginOpen(false);
            }}
          />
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
      {tier ? (
        <span className="hidden md:inline-flex">
          <PlanBadge tier={tier} />
        </span>
      ) : null}
      <CaretDown aria-hidden className="hidden size-3 text-muted-foreground md:block" />
    </button>
  );

  return (
    <div className="flex items-center gap-2">
      <div className="hidden md:block">{languageSelect}</div>
      <AccountPanel
        title={copy.available}
        mobile={mobile}
        open={panel === "credits"}
        onOpenChange={(open) => setPanel(open ? "credits" : null)}
        trigger={
          <Button
            variant="outline"
            className="h-10 gap-1.5 rounded-full px-3 tabular-nums"
            aria-label={`${copy.available}: ${number(user?.credits)}`}
          >
            <Coins aria-hidden className="size-4" />
            <span>{number(user?.credits)}</span>
            <span className="hidden lg:inline">{copy.credits}</span>
          </Button>
        }
      >
        <p className="text-sm text-muted-foreground">{copy.available}</p>
        <p className="mt-1 mb-4 text-3xl font-medium tracking-tight tabular-nums">
          {number(user?.credits)}
        </p>
        {accountError}
        <dl className="space-y-3 text-sm">
          {(
            [
              [copy.daily, user?.dailyBalance],
              [copy.subscription, user?.subscriptionBalance],
              [copy.permanent, user?.permanentBalance],
            ] as const
          ).map(([label, balance]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium tabular-nums">{number(balance)}</dd>
            </div>
          ))}
        </dl>
        <div className="my-4 space-y-2 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
          <p>{copy.dailyNote}</p>
          {user?.plan.nextRefreshAt ? (
            <p>
              {copy.refresh}{" "}
              {new Intl.DateTimeFormat(locale, {
                dateStyle: "medium",
                timeZone: user.timezone,
              }).format(new Date(user.plan.nextRefreshAt))}
            </p>
          ) : null}
          <p>{copy.permanentNote}</p>
        </div>
        <Button asChild className="w-full rounded-full">
          <Link onClick={closePanel} to={`${pricingPath}?tab=subscription`}>
            {tier === "free" ? copy.subscribe : copy.plans}
          </Link>
        </Button>
      </AccountPanel>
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
            {tier ? <PlanBadge tier={tier} /> : null}
          </div>
          <p className="mt-1 truncate text-xs text-muted-foreground">{session.user.email}</p>
        </div>
        {accountError}
        <div className="grid gap-1">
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
          <Button variant="ghost" asChild className="justify-start">
            <Link onClick={closePanel} to={`${ROUTES.HOME}?tab=account`}>
              <GearSix aria-hidden />
              {copy.settings}
            </Link>
          </Button>
          {tier && tier !== "free" ? (
            <Button variant="ghost" asChild className="justify-start">
              <Link onClick={closePanel} to={`${ROUTES.HOME}?tab=billing`}>
                {copy.manage}
              </Link>
            </Button>
          ) : null}
          {tier && tier !== "pro" ? (
            <Button asChild className="my-2 rounded-full">
              <Link onClick={closePanel} to={pricingPath}>
                {tier === "free" ? copy.plans : copy.upgrade}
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
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent
          hideCloseButton
          className="flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-4xl flex-col gap-0 overflow-hidden rounded-2xl p-0"
          style={{ zIndex: 60 }}
        >
          <div className="shrink-0 border-b border-border px-5 py-5 pr-12 sm:px-6">
            <DialogTitle>{copy.history}</DialogTitle>
            <DialogDescription className="mt-2">{copy.historyAll}</DialogDescription>
          </div>
          <DialogClose asChild>
            <Button
              variant="ghost"
              className="absolute right-2 top-2 size-11 p-0"
              aria-label={copy.close}
            >
              <X aria-hidden className="size-4" />
            </Button>
          </DialogClose>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6">
            {historyOpen ? <MarketingToolHistory locale={locale} isSignedIn={true} /> : null}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
