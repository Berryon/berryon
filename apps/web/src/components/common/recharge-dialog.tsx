import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatCount } from "@/i18n/format";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { getModelDisplayName } from "@/lib/model-display";
import { getModelIcon } from "@/lib/model-icons";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useRechargeStore } from "@/stores/use-recharge-store";
import { openSubscriptionDialog } from "@/stores/use-subscription-store";
import { LockKeyIcon } from "@phosphor-icons/react";
import { CREDIT_PACKAGES, type CreditPackage } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { PackageCard } from "./recharge-package-card";

const FAQ_KEYS = [
  "paymentMethods",
  "refund",
  "expire",
  "failure",
  "delivery",
  "tierDiff",
  "imageCost",
  "videoCost",
  "editCost",
] as const;

const RECHARGE_MODEL_FAMILIES = [
  { id: "gpt-image-2", name: getModelDisplayName("gpt-image-2") },
  { id: "nano-banana-2", name: "Nano Banana 2" },
  { id: "flux-2-pro", name: "FLUX 2 Pro" },
  { id: "seedream-5-lite", name: "SeedDream 5 Lite" },
  { id: "kling-v3-pro", name: "Kling 3.0 Pro" },
  { id: "seedance-v1.5-pro", name: "SeedDance 1.5 Pro" },
  { id: "seedance-2.0", name: "Seedance 2.0" },
] as const;

const MODEL_MARQUEE_SPEED_PX_PER_SECOND = 18;
const MODEL_MARQUEE_EDGE_PAUSE_MS = 900;

export function RechargeDialog() {
  const { isOpen, reason, close } = useRechargeStore();
  const { t, i18n } = useTranslation(["common", "public"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const { data: session } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [checkoutPackageId, setCheckoutPackageId] = useState<string | null>(null);
  const isAuthenticated = Boolean(session);
  const isInsufficient = reason === "insufficient_credits";

  const { data: userData } = useQuery({
    queryKey: ["user", "me"],
    queryFn: async () => {
      const response = await api.api.user.me.$get();
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message);
      return json.data;
    },
    enabled: isOpen && isAuthenticated,
  });

  useEffect(() => {
    if (!isOpen) setCheckoutPackageId(null);
  }, [isOpen]);

  const handleOpenSubscription = () => {
    close();
    openSubscriptionDialog();
  };

  const handlePurchasePackage = async (pkg: CreditPackage) => {
    if (checkoutPackageId) return;

    if (!session) {
      const loginReturnLocation =
        location.pathname === ROUTES.LOGIN
          ? { pathname: ROUTES.HOME, search: "", hash: "" }
          : location;
      close();
      navigate(ROUTES.LOGIN, { state: { from: loginReturnLocation } });
      return;
    }

    setCheckoutPackageId(pkg.id);
    try {
      const returnPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      const response = await api.api.checkout.$post({
        json: {
          packageId: pkg.id,
          returnPath: returnPath.startsWith("/") ? returnPath : "/",
        },
      });
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || t("common:errors.checkoutFailed"));
      }
      window.location.assign(json.data.checkoutUrl);
    } catch (error) {
      setCheckoutPackageId(null);
      toast.error(error instanceof Error ? error.message : t("common:errors.checkoutFailed"));
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && close()}>
      <DialogContent
        style={{ zIndex: 600 }}
        className={cn(
          "max-h-[92vh] overflow-y-auto border-border/60 bg-card p-0 sm:max-w-4xl lg:max-w-5xl",
          // Subtle ambient glow at the top of the dialog
          "[background:radial-gradient(120%_60%_at_50%_-10%,hsl(var(--primary)/0.04),transparent_70%),hsl(var(--card))]",
        )}
      >
        <DialogHeader className="space-y-0 px-7 pt-9 pb-7 sm:px-8">
          <div className="flex items-start justify-between gap-6">
            <div>
              <p className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
                {t("common:recharge.eyebrow")}
              </p>
              <DialogTitle className="mt-3 font-serif text-4xl font-normal leading-[0.95] tracking-tight sm:text-5xl">
                {isInsufficient
                  ? t("common:recharge.titleInsufficient")
                  : t("common:recharge.title")}
              </DialogTitle>
              <DialogDescription className="mt-4 max-w-md text-sm text-muted-foreground">
                {isInsufficient
                  ? t("common:recharge.subtitleInsufficient")
                  : t("common:recharge.subtitle")}
              </DialogDescription>
            </div>
            {userData?.credits != null && (
              <div className="shrink-0 text-right">
                <p className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
                  {t("common:recharge.balanceLabel")}
                </p>
                <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight text-primary">
                  {formatCount(userData.credits, language)}
                </p>
                <p className="mt-0.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  {t("common:recharge.balanceUnit")}
                </p>
              </div>
            )}
          </div>
        </DialogHeader>

        <div className="grid gap-4 px-7 pt-3 sm:grid-cols-3 sm:px-8">
          {CREDIT_PACKAGES.map((pkg, idx) => (
            <PackageCard
              key={pkg.id}
              pkg={pkg}
              index={idx + 1}
              language={language}
              checkoutPackageId={checkoutPackageId}
              onPurchase={handlePurchasePackage}
            />
          ))}
        </div>

        <RechargeTrustStrip />

        <section className="mx-7 mt-5 mb-7 rounded-xl border border-border sm:mx-8">
          <header className="flex items-center justify-between px-5 py-3">
            <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              {t("common:recharge.faqTitle")}
            </p>
            <p className="text-[10px] text-muted-foreground/70">
              {t("common:recharge.faqExpandHint")}
            </p>
          </header>
          <div className="border-t border-border">
            <Accordion type="single" collapsible className="w-full">
              {FAQ_KEYS.map((key) => (
                <AccordionItem
                  key={key}
                  value={key}
                  className="border-b border-border last:border-b-0"
                >
                  <AccordionTrigger className="px-5 py-3 text-xs hover:no-underline data-[state=open]:bg-muted/30">
                    {t(`common:recharge.faq.${key}Q`)}
                  </AccordionTrigger>
                  <AccordionContent className="max-w-2xl px-5 pb-3 text-xs leading-relaxed text-muted-foreground">
                    {t(`common:recharge.faq.${key}A`)}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </section>

        <footer className="mx-7 mb-7 flex flex-col gap-3 rounded-xl border border-border bg-muted/20 px-5 py-4 sm:mx-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t("common:recharge.subscriptionPrompt")}
          </p>
          <button
            type="button"
            onClick={handleOpenSubscription}
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent"
          >
            {t("common:recharge.subscriptionCta")}
          </button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

function RechargeTrustStrip() {
  const { t } = useTranslation("common");

  return (
    <section className="mx-7 mt-5 overflow-hidden rounded-xl border border-border bg-muted/25 sm:mx-8">
      <div className="grid gap-0 sm:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 border-b border-border px-5 py-4 sm:border-r sm:border-b-0">
          <p className="text-[11px] font-medium text-foreground">
            {t("common:recharge.trustModelsLabel")}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            {t("common:recharge.trustModelsText")}
          </p>
          <RechargeModelMarquee />
        </div>

        <div className="flex items-center gap-3 px-5 py-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-background">
            <LockKeyIcon size={17} weight="bold" aria-hidden />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <StripeWordmark className="h-4 w-auto text-foreground" />
              <span className="text-[11px] font-medium text-foreground">
                {t("common:recharge.securePaymentLabel")}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              {t("common:recharge.securePaymentText")}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function RechargeModelMarquee() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let animationFrame = 0;
    let direction = 1;
    let lastTime = performance.now();
    let pauseUntil = lastTime + MODEL_MARQUEE_EDGE_PAUSE_MS;

    const updateOverflow = () => {
      setIsOverflowing(viewport.scrollWidth - viewport.clientWidth > 1);
    };

    const tick = (time: number) => {
      const maxScroll = viewport.scrollWidth - viewport.clientWidth;

      if (maxScroll > 1 && !reducedMotionQuery.matches && time >= pauseUntil) {
        const delta = ((time - lastTime) / 1000) * MODEL_MARQUEE_SPEED_PX_PER_SECOND * direction;
        viewport.scrollLeft = Math.max(0, Math.min(maxScroll, viewport.scrollLeft + delta));

        if (viewport.scrollLeft >= maxScroll - 0.5) {
          direction = -1;
          pauseUntil = time + MODEL_MARQUEE_EDGE_PAUSE_MS;
        } else if (viewport.scrollLeft <= 0.5) {
          direction = 1;
          pauseUntil = time + MODEL_MARQUEE_EDGE_PAUSE_MS;
        }
      }

      lastTime = time;
      animationFrame = requestAnimationFrame(tick);
    };

    updateOverflow();
    const resizeObserver = new ResizeObserver(updateOverflow);
    resizeObserver.observe(viewport);
    if (viewport.firstElementChild) resizeObserver.observe(viewport.firstElementChild);
    animationFrame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
    };
  }, []);

  const edgeMaskStyle = isOverflowing
    ? {
        maskImage:
          "linear-gradient(to right, transparent, black 24px, black calc(100% - 24px), transparent)",
        WebkitMaskImage:
          "linear-gradient(to right, transparent, black 24px, black calc(100% - 24px), transparent)",
      }
    : undefined;

  return (
    <div
      ref={viewportRef}
      style={edgeMaskStyle}
      className="relative mt-3 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      aria-label={RECHARGE_MODEL_FAMILIES.map((model) => model.name).join(", ")}
    >
      <div className="flex w-max gap-2 pr-8">
        {RECHARGE_MODEL_FAMILIES.map(({ id, name }) => {
          const { Color: Icon } = getModelIcon(id);

          return (
            <div
              key={id}
              className="flex h-9 shrink-0 items-center gap-2 rounded-md border border-border bg-background px-3 text-muted-foreground"
            >
              <Icon size={17} className="shrink-0" />
              <span className="text-[11px] font-medium">{name}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StripeWordmark({ className }: { className?: string }) {
  return (
    <svg viewBox="54 36 360.02 149.84" className={className} role="img" aria-label="Stripe">
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M414,113.4c0-25.6-12.4-45.8-36.1-45.8c-23.8,0-38.2,20.2-38.2,45.6c0,30.1,17,45.3,41.4,45.3c11.9,0,20.9-2.7,27.7-6.5v-20c-6.8,3.4-14.6,5.5-24.5,5.5c-9.7,0-18.3-3.4-19.4-15.2h48.9C413.8,121,414,115.8,414,113.4z M364.6,103.9c0-11.3,6.9-16,13.2-16c6.1,0,12.6,4.7,12.6,16H364.6z M301.1,67.6c-9.8,0-16.1,4.6-19.6,7.8l-1.3-6.2h-22v116.6l25-5.3l0.1-28.3c3.6,2.6,8.9,6.3,17.7,6.3c17.9,0,34.2-14.4,34.2-46.1C335.1,83.4,318.6,67.6,301.1,67.6z M295.1,136.5c-5.9,0-9.4-2.1-11.8-4.7l-0.1-37.1c2.6-2.9,6.2-4.9,11.9-4.9c9.1,0,15.4,10.2,15.4,23.3C310.5,126.5,304.3,136.5,295.1,136.5z M223.8,61.7l25.1-5.4V36l-25.1,5.3V61.7z M223.8,69.3h25.1v87.5h-25.1V69.3z M196.9,76.7l-1.6-7.4h-21.6v87.5h25V97.5c5.9-7.7,15.9-6.3,19-5.2v-23C214.5,68.1,202.8,65.9,196.9,76.7z M146.9,47.6l-24.4,5.2l-0.1,80.1c0,14.8,11.1,25.7,25.9,25.7c8.2,0,14.2-1.5,17.5-3.3V135c-3.2,1.3-19,5.9-19-8.9V90.6h19V69.3h-19L146.9,47.6z M79.3,94.7c0-3.9,3.2-5.4,8.5-5.4c7.6,0,17.2,2.3,24.8,6.4V72.2c-8.3-3.3-16.5-4.6-24.8-4.6C67.5,67.6,54,78.2,54,95.9c0,27.6,38,23.2,38,35.1c0,4.6-4,6.1-9.6,6.1c-8.3,0-18.9-3.4-27.3-8v23.8c9.3,4,18.7,5.7,27.3,5.7c20.8,0,35.1-10.3,35.1-28.2C117.4,100.6,79.3,105.9,79.3,94.7z"
      />
    </svg>
  );
}
