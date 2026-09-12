import { BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { api, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { getCheckoutReturnState } from "@/lib/checkout-return";
import {
  getReleaseCampaignStorage,
  markReleaseCampaignSeen,
  RELEASE_CAMPAIGN_STORAGE_KEY,
  shouldShowReleaseCampaign,
} from "@/lib/release-campaign";
import { ROUTES } from "@/lib/routes";
import { getWelcomePricingState } from "@/lib/welcome-pricing";
import { useRechargeStore } from "@/stores/use-recharge-store";
import { useSubscriptionStore } from "@/stores/use-subscription-store";
import { ReleaseCampaignDialog } from "./release-campaign-dialog";

const SubscriptionPricingContent = lazy(() =>
  import("@/components/common/subscription-dialog").then((module) => ({
    default: module.SubscriptionPricingContent,
  })),
);

export function AppEntryDialogs() {
  const { data: session, isPending } = useSession();
  const { t } = useTranslation("common");
  const location = useLocation();
  const navigate = useNavigate();
  const userId = session?.user.id;
  const campaignId = `welcome-pricing:${userId}`;
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const [, refreshStorage] = useState(0);
  const storage = typeof window === "undefined" ? null : getReleaseCampaignStorage(window);
  const hasSeen =
    dismissedId === campaignId ||
    Boolean(storage && !shouldShowReleaseCampaign(storage, campaignId));
  const isCheckoutReturn = Boolean(getCheckoutReturnState(location.search));
  const isSubscriptionOpen = useSubscriptionStore((state) => state.isOpen);
  const isRechargeOpen = useRechargeStore((state) => state.isOpen);
  const {
    data: user,
    isPending: isUserPending,
    isError,
  } = useQuery({
    queryKey: ["user", "me", userId],
    queryFn: () => unwrap(api.api.user.me.$get()),
    enabled: Boolean(userId) && location.pathname === ROUTES.HOME && !hasSeen && !isCheckoutReturn,
    retry: false,
  });
  const dismiss = useCallback(() => {
    if (storage) markReleaseCampaignSeen(storage, campaignId);
    setDismissedId(campaignId);
  }, [campaignId, storage]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === RELEASE_CAMPAIGN_STORAGE_KEY) refreshStorage((value) => value + 1);
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  useEffect(() => {
    if (userId && isCheckoutReturn) dismiss();
  }, [dismiss, isCheckoutReturn, userId]);

  const state = getWelcomePricingState({
    pathname: location.pathname,
    userId,
    seen: hasSeen || isCheckoutReturn,
    pending: isPending || isUserPending,
    failed: isError,
    plan: user?.plan,
  });
  const paymentOpen = isSubscriptionOpen || isRechargeOpen || isCheckoutReturn;
  const isOpen = state === "show" && !paymentOpen;
  const percent = BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT;

  return (
    <>
      <ReleaseCampaignDialog blocked={state !== "skip" || paymentOpen} />
      <Dialog open={isOpen} onOpenChange={(open) => !open && dismiss()}>
        <DialogContent
          style={{ zIndex: 600 }}
          className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] max-w-[1240px] flex-col gap-0 overflow-hidden rounded-3xl border-foreground/15 bg-background p-0 shadow-[0_32px_120px_hsl(var(--background)/0.8),inset_0_1px_0_hsl(var(--foreground)/0.08)] sm:max-w-[1240px]"
        >
          <div className="shrink-0 px-10 py-6 text-center sm:px-16 sm:pt-8">
            <p className="mb-4 inline-flex rounded-full border border-foreground/10 bg-foreground/[0.035] px-3 py-1 font-mono text-[11px] tracking-wider text-muted-foreground">
              {t("subscription.welcome.badge", { percent })}
            </p>
            <DialogTitle className="text-balance text-2xl font-medium leading-tight tracking-tight sm:text-3xl">
              {t("subscription.welcome.title")}
            </DialogTitle>
            <DialogDescription className="mx-auto mt-3 max-w-2xl text-pretty leading-6">
              {t("subscription.welcome.subtitle", { percent })}
            </DialogDescription>
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-5 sm:px-8 sm:pb-6">
            {isOpen ? (
              <Suspense
                fallback={
                  <p
                    role="status"
                    className="flex min-h-[590px] items-center justify-center text-muted-foreground"
                  >
                    {t("status.loading")}
                  </p>
                }
              >
                <SubscriptionPricingContent
                  plansOnly
                  onBeforeNavigate={dismiss}
                  onOpenRecharge={() => {
                    dismiss();
                    navigate(`${ROUTES.PRICING}?tab=credits`);
                  }}
                />
              </Suspense>
            ) : null}
          </div>
          <div className="flex shrink-0 flex-col gap-2 border-t border-border/60 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <p className="max-w-xl text-xs leading-5 text-muted-foreground">
              {t("subscription.welcome.terms")}
            </p>
            <div className="flex shrink-0 items-center justify-between gap-4">
              <Button variant="link" className="px-0 text-muted-foreground" asChild>
                <Link to={`${ROUTES.PRICING}?tab=subscription`} onClick={dismiss}>
                  {t("subscription.welcome.compare")}
                </Link>
              </Button>
              <Button variant="ghost" onClick={dismiss}>
                {t("subscription.welcome.explore")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
