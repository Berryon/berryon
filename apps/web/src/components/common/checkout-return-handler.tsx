import { runCheckoutConfettiFireworks } from "@/lib/checkout-confetti";
import { showCheckoutSuccessToast } from "@/lib/checkout-success-feedback";
import { useQueryClient } from "@tanstack/react-query";
import confetti from "canvas-confetti";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

export function CheckoutReturnHandler() {
  const handledRef = useRef(false);
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { t } = useTranslation("common");

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (handledRef.current || params.get("recharge") !== "success") {
      return;
    }

    handledRef.current = true;
    showCheckoutSuccessToast(t("recharge.paymentSuccess"));
    queryClient.invalidateQueries({ queryKey: ["user", "me"] });
    queryClient.invalidateQueries({ queryKey: ["orders"] });

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!prefersReducedMotion) {
      runCheckoutConfettiFireworks(confetti);
    }

    params.delete("recharge");
    params.delete("session_id");
    params.delete("success");
    params.delete("tab");
    const nextSearch = params.toString();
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
