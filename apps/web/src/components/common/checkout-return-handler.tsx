import { useQueryClient } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";

const FIREWORK_PARTICLES = Array.from({ length: 36 }, (_, index) => {
  const angle = (index / 36) * Math.PI * 2;
  const distance = 72 + (index % 4) * 18;
  return {
    id: index,
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance,
    delay: (index % 9) * 18,
    size: 3 + (index % 3),
  };
});

export function CheckoutReturnHandler() {
  const [showFireworks, setShowFireworks] = useState(false);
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
    toast.success(t("recharge.paymentSuccess"));
    queryClient.invalidateQueries({ queryKey: ["user", "me"] });
    queryClient.invalidateQueries({ queryKey: ["orders"] });

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!prefersReducedMotion) {
      setShowFireworks(true);
      window.setTimeout(() => setShowFireworks(false), 2200);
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

  if (!showFireworks) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden" aria-hidden="true">
      <div className="checkout-success-firework left-[28%] top-[24%]">
        {FIREWORK_PARTICLES.map((particle) => (
          <span
            key={`left-${particle.id}`}
            className="checkout-success-particle"
            style={
              {
                "--tx": `${particle.x}px`,
                "--ty": `${particle.y}px`,
                "--delay": `${particle.delay}ms`,
                "--size": `${particle.size}px`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="checkout-success-firework left-[68%] top-[30%]">
        {FIREWORK_PARTICLES.map((particle) => (
          <span
            key={`right-${particle.id}`}
            className="checkout-success-particle"
            style={
              {
                "--tx": `${particle.x * 0.82}px`,
                "--ty": `${particle.y * 0.82}px`,
                "--delay": `${particle.delay + 120}ms`,
                "--size": `${particle.size}px`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="checkout-success-firework left-1/2 top-[18%]">
        {FIREWORK_PARTICLES.slice(0, 24).map((particle) => (
          <span
            key={`center-${particle.id}`}
            className="checkout-success-particle"
            style={
              {
                "--tx": `${particle.x * 0.62}px`,
                "--ty": `${particle.y * 0.62}px`,
                "--delay": `${particle.delay + 240}ms`,
                "--size": `${particle.size}px`,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
