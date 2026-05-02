import { runCheckoutConfettiFireworks } from "@/lib/checkout-confetti";
import { cleanCheckoutReturnSearch, getCheckoutReturnState } from "@/lib/checkout-return";
import { showCheckoutSuccessToast } from "@/lib/checkout-success-feedback";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import { useQueryClient } from "@tanstack/react-query";
import confetti from "canvas-confetti";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

export function CheckoutReturnHandler() {
  const handledSearchRef = useRef<string | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { t } = useTranslation("common");

  useEffect(() => {
    const returnState = getCheckoutReturnState(location.search);
    if (!returnState) {
      handledSearchRef.current = null;
      return;
    }

    if (handledSearchRef.current === location.search) {
      return;
    }

    handledSearchRef.current = location.search;
    if (returnState === "success") {
      showCheckoutSuccessToast(t("recharge.paymentSuccess"));
      queryClient.invalidateQueries({ queryKey: ["user", "me"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });

      const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!prefersReducedMotion) {
        runCheckoutConfettiFireworks(confetti);
      }
    } else {
      openRechargeDialog();
    }

    const nextSearch = cleanCheckoutReturnSearch(location.search);
    navigate(
      {
        pathname: location.pathname,
        search: nextSearch ? `?${nextSearch}` : "",
        hash: location.hash,
      },
      { replace: true },
    );
  }, [location.hash, location.pathname, location.search, navigate, queryClient, t]);

  return null;
}
