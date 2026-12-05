import type { BerryonSubscriptionPlan, SubscriptionBillingInterval } from "@repo/shared";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { getCheckoutReturnPath } from "@/lib/checkout-return";
import { ROUTES } from "@/lib/routes";
import { trackCheckoutEvent } from "../../marketing/lib/marketing-analytics";

type SubscriptionCheckoutOptions = {
  checkoutFailedMessage: string;
  onBeforeNavigate?: () => void;
};

/**
 * Subscription checkout, shared by the public pricing page and the in-app subscription dialog.
 * Redirects to login first, then opens the Stripe checkout session.
 */
export function useSubscriptionCheckout({
  checkoutFailedMessage,
  onBeforeNavigate,
}: SubscriptionCheckoutOptions) {
  const [pendingPlanId, setPendingPlanId] = useState<string | null>(null);
  const [pendingInterval, setPendingInterval] = useState<SubscriptionBillingInterval | null>(null);
  const { data: session } = useSession();
  const location = useLocation();
  const navigate = useNavigate();

  async function subscribe(plan: BerryonSubscriptionPlan, interval: SubscriptionBillingInterval) {
    if (pendingPlanId) return;

    if (!session) {
      const loginReturnLocation =
        location.pathname === ROUTES.LOGIN
          ? { hash: "", pathname: ROUTES.HOME, search: "" }
          : location;
      onBeforeNavigate?.();
      navigate(ROUTES.LOGIN, { state: { from: loginReturnLocation } });
      return;
    }

    setPendingPlanId(plan.id);
    setPendingInterval(interval);
    try {
      const response = await api.api.checkout.subscription.$post({
        json: {
          tier: plan.tier,
          interval,
          returnPath: getCheckoutReturnPath(window.location),
        },
      });
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || checkoutFailedMessage);
      trackCheckoutEvent("checkout_started", {
        checkout_kind: "subscription",
        item_id: plan.id,
        billing_interval: interval,
      });
      onBeforeNavigate?.();
      window.location.assign(json.data.checkoutUrl);
    } catch (error) {
      setPendingPlanId(null);
      setPendingInterval(null);
      toast.error(error instanceof Error ? error.message : checkoutFailedMessage);
    }
  }

  return { pendingInterval, pendingPlanId, subscribe };
}
