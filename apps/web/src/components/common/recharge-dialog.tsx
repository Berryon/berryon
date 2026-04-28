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
import { cn } from "@/lib/utils";
import { useRechargeStore } from "@/stores/use-recharge-store";
import { CREDIT_PACKAGES, type CreditPackage } from "@repo/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";

// FAQ ordered by user decision flow:
// risk concerns first (refund / expire / failure / delivery / tier-diff),
// usage estimates last (image / video / edit cost).
const FAQ_KEYS = [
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
      const isCanvas = location.pathname.startsWith("/canvas/");
      const response = await api.api.checkout.$post({
        json: {
          packageId,
          ...(isCanvas ? { returnPath: location.pathname } : {}),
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
          "max-h-[92vh] overflow-y-auto border-border/60 bg-card p-0 sm:max-w-3xl",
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
              <DialogDescription className="mt-4 max-w-sm text-sm text-muted-foreground">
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

        {/* ─── FAQ (inline, no redirect) ─── */}
        <section className="mx-7 mt-7 mb-7 rounded-xl border border-border sm:mx-8">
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
                  <AccordionContent className="px-5 pb-3 text-xs leading-relaxed text-muted-foreground">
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
