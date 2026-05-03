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
import { formatCount, formatCurrency } from "@/i18n/format";
import { api } from "@/lib/api";
import { getModelIcon } from "@/lib/model-icons";
import { cn } from "@/lib/utils";
import { useRechargeStore } from "@/stores/use-recharge-store";
import { LockKeyIcon } from "@phosphor-icons/react";
import { CREDIT_PACKAGES, type CreditPackage } from "@repo/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";

// FAQ ordered by user decision flow:
// payment method clarity first, then risk concerns (refund / expire / failure / delivery / tier-diff),
// usage estimates last (image / video / edit cost).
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

// Image-count translation: standard model ≈ 8 cr/image, premium ≈ 16 cr/image.
// {{hi}} from standard divisor, {{lo}} from premium divisor.
const STD_CREDITS_PER_IMAGE = 8;
const PREMIUM_CREDITS_PER_IMAGE = 16;

const PACKAGE_TAGLINE_KEY: Record<CreditPackage["id"], string> = {
  starter: "starterTagline",
  professional: "standardTagline",
  enterprise: "powerTagline",
};

const RECHARGE_MODEL_FAMILIES = [
  { id: "gpt-image-2", name: "GPT Image 2", provider: "fal" },
  { id: "nano-banana-2", name: "Nano Banana 2", provider: "fal" },
  { id: "flux-2-pro", name: "FLUX 2 Pro", provider: "fal" },
  { id: "seedream-5-lite", name: "SeedDream 5 Lite", provider: "fal" },
  { id: "kling-v3-pro", name: "Kling 3.0 Pro", provider: "fal" },
  { id: "seedance-v1.5-pro", name: "SeedDance 1.5 Pro", provider: "fal" },
  { id: "seedance-2.0", name: "Seedance 2.0", provider: "fal" },
] as const;

const MODEL_MARQUEE_SPEED_PX_PER_SECOND = 18;
const MODEL_MARQUEE_EDGE_PAUSE_MS = 900;
const MAX_CHECKOUT_RETURN_PATH_LENGTH = 200;

function buildCheckoutReturnPath(location: ReturnType<typeof useLocation>): string {
  const fullPath = `${location.pathname}${location.search}${location.hash}`;

  if (fullPath.length <= MAX_CHECKOUT_RETURN_PATH_LENGTH) {
    return fullPath;
  }

  return location.pathname;
}

export function RechargeDialog() {
  const { isOpen, reason, close } = useRechargeStore();
  const { t, i18n } = useTranslation(["common", "public"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const location = useLocation();
  const isInsufficient = reason === "insufficient_credits";

  const { data: userData } = useQuery({
    queryKey: ["user", "me"],
    queryFn: async () => {
      const response = await api.api.user.me.$get();
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message);
      return json.data;
    },
  });

  const checkout = useMutation({
    mutationFn: async (packageId: string) => {
      const response = await api.api.checkout.$post({
        json: {
          packageId,
          returnPath: buildCheckoutReturnPath(location),
        },
      });
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || t("common:errors.checkoutFailed"));
      return json.data;
    },
    onSuccess: (data) => {
      window.location.href = data.checkoutUrl;
    },
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && close()}>
      <DialogContent
        className={cn(
          "max-h-[92vh] overflow-y-auto border-border/60 bg-card p-0 sm:max-w-4xl lg:max-w-5xl",
          // Subtle ambient glow at the top of the dialog
          "[background:radial-gradient(120%_60%_at_50%_-10%,hsl(var(--primary)/0.04),transparent_70%),hsl(var(--card))]",
        )}
      >
        {/* ─── Header ─── */}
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

        {/* ─── Packages ─── */}
        <div className="grid gap-4 px-7 pt-3 sm:grid-cols-3 sm:px-8">
          {CREDIT_PACKAGES.map((pkg, idx) => (
            <PackageCard
              key={pkg.id}
              pkg={pkg}
              index={idx + 1}
              language={language}
              loading={checkout.isPending}
              onSelect={() => checkout.mutate(pkg.id)}
            />
          ))}
        </div>

        <RechargeTrustStrip />

        {/* ─── FAQ (inline, no redirect) ─── */}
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
      </DialogContent>
    </Dialog>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Trust strip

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
        {RECHARGE_MODEL_FAMILIES.map(({ id, name, provider }) => {
          const { Color: Icon } = getModelIcon(id, provider);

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

// ─────────────────────────────────────────────────────────────────────────────
// Package card

type PackageCardProps = {
  pkg: CreditPackage;
  index: number;
  language: "zh-CN" | "en";
  loading: boolean;
  onSelect: () => void;
};

function PackageCard({ pkg, index, language, loading, onSelect }: PackageCardProps) {
  const { t } = useTranslation(["common", "public"]);
  const featured = pkg.popular;
  const hasBonus = pkg.bonusPercent > 0;

  const taglineKey = PACKAGE_TAGLINE_KEY[pkg.id];
  const tagline = t(`common:recharge.packageHelpers.${taglineKey}`);

  const imageHi = Math.floor(pkg.credits / STD_CREDITS_PER_IMAGE);
  const imageLo = Math.floor(pkg.credits / PREMIUM_CREDITS_PER_IMAGE);

  const displayName = t(`public:pricingPage.creditPackNames.${pkg.id}`);

  return (
    <article
      className={cn(
        "relative flex flex-col rounded-xl p-5 transition-colors",
        featured
          ? "border border-primary/45 bg-gradient-to-b from-muted/40 to-card shadow-[0_0_0_1px_hsl(var(--primary)/0.08),0_24px_48px_-16px_rgba(0,0,0,0.6)]"
          : "border border-border bg-muted/40 hover:border-border/80",
      )}
    >
      {hasBonus && (
        <BonusStamp percent={pkg.bonusPercent} variant={featured ? "primary" : "outline"} />
      )}

      <header>
        <p className="font-serif text-2xl italic leading-none text-muted-foreground">
          {String(index).padStart(2, "0")}
        </p>
        <h3 className={cn("mt-3 text-sm tracking-tight", featured ? "font-bold" : "font-semibold")}>
          {displayName}
          {featured && (
            <span className="ml-1.5 text-[10px] font-bold uppercase tracking-widest text-primary">
              {t("common:recharge.recommendedTag")}
            </span>
          )}
        </h3>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{tagline}</p>
      </header>

      <div className="mt-6">
        <p
          className={cn(
            "font-bold tabular-nums tracking-tight leading-[0.94]",
            featured ? "text-5xl text-foreground" : "text-4xl",
          )}
        >
          {formatCount(pkg.credits, language)}
        </p>
        <p className="mt-1 text-[11px] text-muted-foreground">
          {t("common:recharge.packageHelpers.imageRange", {
            hi: imageHi,
            lo: imageLo,
          })}
        </p>
      </div>

      <div
        className={cn("mt-auto pt-6 border-t", featured ? "border-primary/25" : "border-border")}
      >
        <span className="text-2xl font-bold tabular-nums tracking-tight">
          {formatCurrency(pkg.price, pkg.currency, language)}
        </span>
        <button
          type="button"
          disabled={loading}
          onClick={onSelect}
          className={cn(
            "mt-3 w-full rounded-md text-xs transition-colors",
            featured
              ? "bg-foreground py-2.5 font-semibold text-background hover:opacity-90"
              : "border border-border bg-transparent py-2 font-medium text-foreground hover:bg-muted hover:border-foreground/30",
            loading && "cursor-wait opacity-60",
          )}
        >
          {loading
            ? t("common:actions.processing")
            : featured
              ? t("common:recharge.selectNamed", { name: displayName })
              : t("common:recharge.selectShort")}
        </button>
      </div>
    </article>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Bonus stamp — circular, tilted, dashed inner ring.
// `primary` variant: solid yellow on the featured card (Hero).
// `outline` variant: dark fill with primary border on side cards (Featured).

type BonusStampProps = {
  percent: number;
  variant: "primary" | "outline";
};

function BonusStamp({ percent, variant }: BonusStampProps) {
  const { t } = useTranslation("common");
  const isPrimary = variant === "primary";

  return (
    <div
      className={cn(
        "absolute -top-5 -right-5 z-10 flex h-[76px] w-[76px] flex-col items-center justify-center rounded-full text-center font-extrabold leading-none",
        // Tilt direction differs to add visual rhythm between the two stamps
        isPrimary ? "rotate-[8deg]" : "-rotate-[7deg]",
        // Color & shadow stack
        isPrimary
          ? [
              "bg-primary text-primary-foreground",
              "shadow-[0_0_0_3px_hsl(var(--background)),0_0_0_4px_hsl(var(--primary)/0.5),0_8px_24px_-4px_hsl(var(--primary)/0.45),0_4px_10px_-2px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-2px_4px_rgba(0,0,0,0.08)]",
            ]
          : [
              "border-[1.5px] border-primary/60 bg-muted text-foreground",
              "shadow-[0_0_0_3px_hsl(var(--background)),0_6px_16px_-4px_rgba(0,0,0,0.5),inset_0_1px_0_hsl(var(--primary)/0.1)]",
            ],
      )}
    >
      <span className="text-[8px] font-extrabold uppercase tracking-[0.14em] opacity-85">
        {t("common:recharge.bonusLabel")}
      </span>
      <span
        className={cn(
          "my-0.5 text-lg font-extrabold tracking-tight",
          isPrimary ? "" : "text-primary",
        )}
      >
        +{percent}%
      </span>
      <span className="text-[8px] font-extrabold uppercase tracking-[0.14em] opacity-85">
        {t("common:recharge.bonusExtraLabel")}
      </span>
      {/* Dashed inner ring */}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-[5px] rounded-full border-[1.5px] border-dashed",
          isPrimary ? "border-primary-foreground/45" : "border-primary/35",
        )}
      />
    </div>
  );
}
