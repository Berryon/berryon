import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { runCheckoutConfettiFireworks } from "@/lib/checkout-confetti";
import { readCheckoutConfirmation, trackConfirmedPurchase } from "@/lib/checkout-confirmation";
import {
  cleanCheckoutReturnSearch,
  getCheckoutReturnSessionId,
  getCheckoutReturnState,
} from "@/lib/checkout-return";
import { showCheckoutSuccessToast } from "@/lib/checkout-success-feedback";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import { openSubscriptionDialog } from "@/stores/use-subscription-store";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import confetti from "canvas-confetti";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";

const USER_ME_QUERY_KEY = ["user", "me"] as const;
const ORDERS_QUERY_KEY = ["orders"] as const;
const CHECKOUT_REFRESH_DELAYS_MS = [0, 700, 1400, 2600, 4200] as const;

interface UserMeCacheData {
  plan?: {
    effectiveTier?: string;
  };
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function refreshCheckoutQueries(queryClient: QueryClient, expectSubscription: boolean) {
  for (const delayMs of CHECKOUT_REFRESH_DELAYS_MS) {
    if (delayMs > 0) {
      await wait(delayMs);
    }

    await queryClient.invalidateQueries({ queryKey: USER_ME_QUERY_KEY });
    await queryClient.invalidateQueries({ queryKey: ORDERS_QUERY_KEY });
    await queryClient.refetchQueries({ queryKey: USER_ME_QUERY_KEY });

    if (!expectSubscription) return;

    const userData = queryClient.getQueryData<UserMeCacheData>(USER_ME_QUERY_KEY);
    if (userData?.plan?.effectiveTier && userData.plan.effectiveTier !== "free") {
      return;
    }
  }
}

export function CheckoutReturnHandler() {
  const handledSearchRef = useRef<string | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { t } = useTranslation("common");
  const { data: session, isPending } = useSession();
  const isAuthenticated = Boolean(session);

  useEffect(() => {
    const returnState = getCheckoutReturnState(location.search);
    if (!returnState) {
      handledSearchRef.current = null;
      return;
    }

    if (handledSearchRef.current === location.search) {
      return;
    }

    if (isPending) {
      return;
    }

    handledSearchRef.current = location.search;
    if (!isAuthenticated) {
      handledSearchRef.current = null;
      return;
    }

    let cancelled = false;
    let confirming = false;
    const pendingToastId = `checkout-confirmation:${getCheckoutReturnSessionId(location.search) ?? "missing"}`;
    const finishCheckoutReturn = () => {
      if (cancelled) return;
      const nextSearch = cleanCheckoutReturnSearch(location.search);
      navigate(
        {
          pathname: location.pathname,
          search: nextSearch ? `?${nextSearch}` : "",
          hash: location.hash,
        },
        { replace: true },
      );
    };

    if (returnState === "success" || returnState === "subscription_success") {
      const sessionId = getCheckoutReturnSessionId(location.search);
      const confirmPayment = async () => {
        if (cancelled || confirming) return;
        confirming = true;
        try {
          if (!sessionId) throw new Error("Missing checkout session");
          const response = await api.api.checkout.confirm.$post({ json: { sessionId } });
          const confirmation = await readCheckoutConfirmation(response);
          if (cancelled) return;
          trackConfirmedPurchase(confirmation);
        } catch {
          confirming = false;
          if (cancelled) return;
          toast.error(t("recharge.confirmationPending"), {
            id: pendingToastId,
            duration: Number.POSITIVE_INFINITY,
            action: {
              label: t("recharge.retryConfirmation"),
              onClick: () => void confirmPayment(),
            },
          });
          return;
        }
        toast.dismiss(pendingToastId);
        showCheckoutSuccessToast(t("recharge.paymentSuccess"));
        const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (!prefersReducedMotion) runCheckoutConfettiFireworks(confetti);
        try {
          await refreshCheckoutQueries(queryClient, returnState === "subscription_success");
        } catch (error) {
          console.error("Failed to refresh confirmed checkout", error);
        }
        confirming = false;
        finishCheckoutReturn();
      };
      void confirmPayment();
    } else if (returnState === "subscription_cancelled") {
      openSubscriptionDialog();
      finishCheckoutReturn();
    } else {
      openRechargeDialog();
      finishCheckoutReturn();
    }
    return () => {
      cancelled = true;
      toast.dismiss(pendingToastId);
      if (handledSearchRef.current === location.search) handledSearchRef.current = null;
    };
  }, [
    isAuthenticated,
    isPending,
    location.hash,
    location.pathname,
    location.search,
    navigate,
    queryClient,
    t,
  ]);

  return null;
}
