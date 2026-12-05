import type { CreditPackage } from "@repo/shared";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { getCheckoutReturnPath } from "@/lib/checkout-return";
import { ROUTES } from "@/lib/routes";
import { trackCheckoutEvent } from "../../marketing/lib/marketing-analytics";

type CreditCheckoutOptions = {
  checkoutFailedMessage: string;
  onBeforeNavigate?: () => void;
  onPackageChoice?: () => void;
};

/**
 * One-time credit pack checkout, shared by the public pricing page and the in-app recharge
 * dialog. Redirects to login first, then opens the Stripe checkout session.
 */
export function useCreditCheckout({
  checkoutFailedMessage,
  onBeforeNavigate,
  onPackageChoice,
}: CreditCheckoutOptions) {
  const [pendingPackageId, setPendingPackageId] = useState<string | null>(null);
  const { data: session } = useSession();
  const location = useLocation();
  const navigate = useNavigate();

  async function purchase(pkg: CreditPackage) {
    if (pendingPackageId) return;
    onPackageChoice?.();

    if (!session) {
      const loginReturnLocation =
        location.pathname === ROUTES.LOGIN
          ? { hash: "", pathname: ROUTES.HOME, search: "" }
          : location;
      onBeforeNavigate?.();
      navigate(ROUTES.LOGIN, { state: { from: loginReturnLocation } });
      return;
    }

    setPendingPackageId(pkg.id);
    try {
      const response = await api.api.checkout.$post({
        json: {
          packageId: pkg.id,
          returnPath: getCheckoutReturnPath(window.location),
        },
      });
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || checkoutFailedMessage);
      trackCheckoutEvent("checkout_started", { checkout_kind: "credits", item_id: pkg.id });
      window.location.assign(json.data.checkoutUrl);
    } catch (error) {
      setPendingPackageId(null);
      toast.error(error instanceof Error ? error.message : checkoutFailedMessage);
    }
  }

  return { pendingPackageId, purchase };
}
