import { Check, Coins, CreditCard, Lightning, Lock, Sparkle } from "@phosphor-icons/react";
import {
  BERRYON_EARLY_BIRD_DISCOUNT_PERCENT,
  BERRYON_SUBSCRIPTION_PLANS,
  type BerryonSubscriptionPlan,
  CREDIT_PACKAGES,
  type CreditPackage,
  getPlanEntitlements,
  getSubscriptionAnnualBillingSavingsUsd,
  getSubscriptionAnnualPriceUsd,
  getSubscriptionDiscountPercent,
  getSubscriptionListMonthlyPriceUsd,
  getSubscriptionMonthlyPriceUsd,
  SIGNUP_BONUS_CREDITS,
  type SubscriptionBillingInterval,
} from "@repo/shared";
import type { TFunction } from "i18next";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { useCreditCheckout } from "@/hooks/use-credit-checkout";
import { useSubscriptionCheckout } from "@/hooks/use-subscription-checkout";

type PricingTab = "credits" | "subscription";
type T = TFunction<["public", "common"]>;

export function resolvePricingTab(search: string): PricingTab {
  return new URLSearchParams(search).get("tab") === "subscription" ? "subscription" : "credits";
}

const IMAGE_COST_STANDARD = 8;
const IMAGE_COST_PREMIUM = 16;
const GIF_COST = 16;
const PACKS = [...CREDIT_PACKAGES].sort((left, right) => left.credits - right.credits);
const FEATURED_PLAN_ID = "pro";

function currency(value: number) {
  return new Intl.NumberFormat("en-US", {
    currency: "USD",
    currencyDisplay: "narrowSymbol",
    style: "currency",
  }).format(value);
}

/**
 * Jump to a purchase section. Scrolling is intentionally instant: smooth
 * scrollIntoView is a no-op in some browsers/settings (which made the tab
 * links appear dead), and the section already carries scroll-margin.
 */
function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ block: "start" });
}

export function PricingPage() {
  const { t, i18n } = useTranslation(["public", "common"]);
  const location = useLocation();
  const navigate = useNavigate();
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const numberFormat = useMemo(
    () => new Intl.NumberFormat(language === "zh-CN" ? "zh-CN" : "en-US"),
    [language],
  );
  // Prerendered HTML has no query string, so both purchase paths render server-side and the
  // URL only decides which section to scroll to after mount.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll once on mount; later URL changes are handled by goToSection.
  useEffect(() => {
    if (resolvePricingTab(location.search) !== "subscription") return;
    scrollToSection("subscription-plans");
    // Intentionally run once: later URL changes are handled by goToSection.
  }, []);

  function goToSection(next: PricingTab, anchor: string) {
    const params = new URLSearchParams(location.search);
    params.set("tab", next);
    void navigate(
      { pathname: location.pathname, search: `?${params.toString()}` },
      { replace: true },
    );
    // Let the router commit the location and finish its scroll restoration before jumping;
    // otherwise the restored position (top) wins and the section link looks dead.
    window.setTimeout(() => scrollToSection(anchor), 120);
  }

  const creditsCopy = (key: string) => t(`public:pricingPage.credits.${key}`);
  const plansCopy = (key: string) => t(`public:pricingPage.plans.${key}`);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-24 sm:px-6">
      <header className="pt-14 pb-6 text-center sm:pt-20">
        <p className="font-medium text-[11px] text-marketing-accent-strong uppercase tracking-[0.22em]">
          {t("public:pricingPage.eyebrow")}
        </p>
        <h1 className="mx-auto mt-4 max-w-3xl text-balance font-serif text-4xl leading-[1.05] sm:text-5xl md:text-6xl">
          {t("public:pricingPage.hero.title")}
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-balance text-muted-foreground leading-7">
          {t("public:pricingPage.hero.description")}
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button
            className="w-full rounded-full sm:w-auto"
            onClick={() => goToSection("credits", "credit-packs")}
            size="lg"
          >
            <Coins className="h-4 w-4" weight="fill" />
            {t("public:pricingPage.hero.creditsCta")}
          </Button>
          <Button
            className="w-full rounded-full sm:w-auto"
            onClick={() => goToSection("subscription", "subscription-plans")}
            size="lg"
            variant="outline"
          >
            <Lightning className="h-4 w-4" weight="fill" />
            {t("public:pricingPage.hero.subscriptionCta")}
          </Button>
        </div>
        <ul className="mx-auto mt-8 flex max-w-4xl flex-wrap items-center justify-center gap-x-7 gap-y-2 text-muted-foreground text-sm">
          {[
            t("public:pricingPage.trust.freeCredits", { count: SIGNUP_BONUS_CREDITS }),
            t("public:pricingPage.trust.neverExpire"),
            t("public:pricingPage.trust.failedRefund"),
            t("public:pricingPage.trust.secure"),
          ].map((item) => (
            <li className="inline-flex items-center gap-1.5" key={item}>
              <Check className="h-3.5 w-3.5" weight="bold" />
              {item}
            </li>
          ))}
        </ul>
      </header>

      <CreditPacksSection
        copy={creditsCopy}
        numberFormat={numberFormat}
        onOpenSubscription={() => goToSection("subscription", "subscription-plans")}
        t={t}
      />

      <ValueSection numberFormat={numberFormat} t={t} />

      <PlansSection
        copy={plansCopy}
        numberFormat={numberFormat}
        onOpenCredits={() => goToSection("credits", "credit-packs")}
        t={t}
      />

      <FaqSection t={t} />
      <FinalCta t={t} />
    </div>
  );
}

function CreditPacksSection({
  copy,
  numberFormat,
  onOpenSubscription,
  t,
}: {
  copy: (key: string) => string;
  numberFormat: Intl.NumberFormat;
  onOpenSubscription: () => void;
  t: T;
}) {
  const { pendingPackageId, purchase } = useCreditCheckout({
    checkoutFailedMessage: t("common:errors.checkoutFailed"),
  });

  return (
    <section
      aria-labelledby="credit-packs"
      className="mt-10 scroll-mt-44 sm:scroll-mt-24"
      id="credit-packs"
    >
      <div className="max-w-2xl">
        <h2 className="font-serif text-3xl leading-tight sm:text-4xl" id="credit-packs-title">
          {copy("title")}
        </h2>
        <p className="mt-3 text-muted-foreground leading-7">{copy("description")}</p>
      </div>
      <div className="mt-8 grid items-stretch gap-4 md:grid-cols-3">
        {PACKS.map((pack) => (
          <CreditPackCard
            key={pack.id}
            numberFormat={numberFormat}
            onPurchase={() => void purchase(pack)}
            pack={pack}
            pending={pendingPackageId === pack.id}
            t={t}
          />
        ))}
      </div>
      <p className="mt-6 text-muted-foreground text-sm">
        {copy("note")}{" "}
        <button
          className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
          onClick={onOpenSubscription}
          type="button"
        >
          {copy("wantMonthly")}
        </button>
      </p>
    </section>
  );
}

function CreditPackCard({
  numberFormat,
  onPurchase,
  pack,
  pending,
  t,
}: {
  numberFormat: Intl.NumberFormat;
  onPurchase: () => void;
  pack: CreditPackage;
  pending: boolean;
  t: T;
}) {
  const featured = pack.popular;
  const price = pack.price / 100;
  const listPrice = pack.listPrice / 100;
  const standardImages = Math.floor(pack.credits / IMAGE_COST_STANDARD);
  const premiumImages = Math.floor(pack.credits / IMAGE_COST_PREMIUM);
  const gifCount = Math.floor(pack.credits / GIF_COST);
  const surface = featured
    ? "border-marketing-accent-border bg-foreground text-background"
    : "border-border bg-card";
  const muted = featured ? "text-background/65" : "text-muted-foreground";
  const rule = featured ? "border-background/15" : "border-border";

  return (
    <article
      className={`relative flex min-h-[440px] flex-col rounded-2xl border p-6 shadow-[0_18px_50px_rgba(0,0,0,0.06)] ${surface}`}
    >
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h3 className="font-medium text-lg">
          {t(`public:pricingPage.creditPackNames.${pack.id}`)}
        </h3>
        {featured ? (
          <span className="rounded-full bg-marketing-accent-soft px-2.5 py-1 font-semibold text-marketing-accent-strong text-xs">
            {t("public:pricingPage.badges.mostPopular")}
          </span>
        ) : pack.bonusPercent > 0 ? (
          <span className="rounded-full border border-marketing-accent-border px-2.5 py-1 font-semibold text-marketing-accent-strong text-xs">
            {t("public:pricingPage.badges.bonus", { percent: pack.bonusPercent })}
          </span>
        ) : null}
      </div>
      <p className={`mt-2 text-sm leading-6 ${muted}`}>
        {t(`public:pricingPage.creditPackDescriptions.${pack.id}`)}
      </p>

      <div className="mt-6">
        <div className="flex items-baseline gap-2">
          <span className="font-semibold text-4xl tracking-tight">
            {numberFormat.format(pack.credits)}
          </span>
          <span className={`text-sm ${muted}`}>{t("public:pricingPage.credits.unit")}</span>
        </div>
        <p className={`mt-1 text-sm ${muted}`}>
          {t("public:pricingPage.credits.imagesEstimate", {
            premium: numberFormat.format(premiumImages),
            standard: numberFormat.format(standardImages),
          })}
        </p>
      </div>

      <div className={`mt-6 border-t pt-5 ${rule}`}>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="font-semibold text-3xl tracking-tight">{currency(price)}</span>
          <span className={`text-sm line-through ${muted}`}>{currency(listPrice)}</span>
          <span
            className={`text-xs ${featured ? "text-marketing-accent-soft" : "text-marketing-accent-strong"}`}
          >
            {t("public:pricingPage.badges.earlyBird", {
              percent: BERRYON_EARLY_BIRD_DISCOUNT_PERCENT,
            })}
          </span>
        </div>
        <p className={`mt-1 text-xs ${muted}`}>
          {t("public:pricingPage.credits.unitPrice", {
            price: currency(price / (pack.credits / 100)),
          })}
        </p>
      </div>

      <ul className={`mt-5 space-y-2 text-sm ${muted}`}>
        {[
          t("public:pricingPage.credits.features.permanent"),
          t("public:pricingPage.credits.features.anyModel"),
          t("public:pricingPage.credits.features.noRenewal"),
        ].map((item) => (
          <li className="flex items-start gap-2" key={item}>
            <Check
              className={`mt-0.5 h-4 w-4 shrink-0 ${featured ? "text-marketing-accent-soft" : "text-marketing-accent"}`}
              weight="bold"
            />
            {item}
          </li>
        ))}
      </ul>

      <div className="mt-auto pt-6">
        <Button
          className={`w-full rounded-full ${
            featured ? "bg-background text-foreground hover:bg-background/90" : ""
          }`}
          disabled={pending}
          onClick={onPurchase}
          size="lg"
        >
          {pending
            ? t("public:pricingPage.credits.opening")
            : t("public:pricingPage.credits.buy", {
                name: t(`public:pricingPage.creditPackNames.${pack.id}`),
              })}
        </Button>
        <p className={`mt-3 flex items-center justify-center gap-1.5 text-xs ${muted}`}>
          <Lock className="h-3.5 w-3.5" />
          {t("public:pricingPage.creditPackExtras.securePayment")} · Stripe
        </p>
        <p className={`mt-1 text-center text-xs ${muted}`}>
          {t("public:pricingPage.credits.gifEstimate", { count: numberFormat.format(gifCount) })}
        </p>
      </div>
    </article>
  );
}

function PlansSection({
  copy,
  numberFormat,
  onOpenCredits,
  t,
}: {
  copy: (key: string) => string;
  numberFormat: Intl.NumberFormat;
  onOpenCredits: () => void;
  t: T;
}) {
  const [billingInterval, setBillingInterval] = useState<SubscriptionBillingInterval>("monthly");
  const { pendingPlanId, subscribe } = useSubscriptionCheckout({
    checkoutFailedMessage: t("common:subscription.checkoutFailed"),
  });
  const annualSavingPercent = Math.max(
    ...BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionDiscountPercent(plan)),
  );

  return (
    <section
      aria-labelledby="subscription-plans"
      className="mt-20 scroll-mt-44 sm:scroll-mt-24"
      id="subscription-plans"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="max-w-2xl">
          <h2
            className="font-serif text-3xl leading-tight sm:text-4xl"
            id="subscription-plans-title"
          >
            {copy("title")}
          </h2>
          <p className="mt-3 text-muted-foreground leading-7">{copy("description")}</p>
        </div>
        <div className="inline-flex shrink-0 rounded-full border border-border bg-muted/50 p-1">
          {(
            [
              ["monthly", copy("monthly")],
              ["annual", copy("annual")],
            ] as const
          ).map(([value, label]) => (
            <button
              aria-pressed={billingInterval === value}
              className={`inline-flex h-9 items-center gap-2 rounded-full px-4 font-medium text-sm transition-colors ${
                billingInterval === value
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              key={value}
              onClick={() => setBillingInterval(value)}
              type="button"
            >
              {label}
              {value === "annual" ? (
                <span className="rounded-full bg-marketing-accent-soft px-1.5 py-0.5 font-semibold text-marketing-accent-strong text-[10px]">
                  {copy("saveBadge").replace("{{percent}}", String(annualSavingPercent))}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 grid items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {BERRYON_SUBSCRIPTION_PLANS.map((plan) => (
          <PlanCard
            billingInterval={billingInterval}
            key={plan.id}
            numberFormat={numberFormat}
            onSubscribe={() => void subscribe(plan, billingInterval)}
            pending={pendingPlanId === plan.id}
            plan={plan}
            t={t}
          />
        ))}
      </div>
      <p className="mt-6 text-muted-foreground text-sm">
        {copy("note")}{" "}
        <button
          className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
          onClick={onOpenCredits}
          type="button"
        >
          {copy("wantCredits")}
        </button>
      </p>
    </section>
  );
}

function PlanCard({
  billingInterval,
  numberFormat,
  onSubscribe,
  pending,
  plan,
  t,
}: {
  billingInterval: SubscriptionBillingInterval;
  numberFormat: Intl.NumberFormat;
  onSubscribe: () => void;
  pending: boolean;
  plan: BerryonSubscriptionPlan;
  t: T;
}) {
  const featured = plan.featured || plan.id === FEATURED_PLAN_ID;
  const entitlements = getPlanEntitlements(plan.tier);
  const price = getSubscriptionMonthlyPriceUsd(plan, billingInterval);
  const listPrice = getSubscriptionListMonthlyPriceUsd(plan, billingInterval);
  const annualTotal = getSubscriptionAnnualPriceUsd(plan);
  const annualSaving = getSubscriptionAnnualBillingSavingsUsd(plan);
  const storageGb = Math.round(entitlements.workspaceStorageLimitBytes / 1024 ** 3);
  const surface = featured
    ? "border-marketing-accent-border bg-foreground text-background"
    : "border-border bg-card";
  const muted = featured ? "text-background/65" : "text-muted-foreground";
  const rule = featured ? "border-background/15" : "border-border";

  return (
    <article className={`flex min-h-[440px] flex-col rounded-2xl border p-6 ${surface}`}>
      <div className="flex min-h-6 items-center justify-between gap-2">
        <h3 className="font-medium text-lg capitalize">{plan.id}</h3>
        {featured ? (
          <span className="rounded-full bg-marketing-accent-soft px-2.5 py-1 font-semibold text-marketing-accent-strong text-xs">
            {t("public:pricingPage.plans.featured")}
          </span>
        ) : null}
      </div>
      <p className={`mt-2 min-h-10 text-sm leading-6 ${muted}`}>
        {t(`public:pricingPage.plans.taglines.${plan.id}`)}
      </p>

      <div className="mt-5">
        <div className="flex items-baseline gap-1">
          <span className="font-semibold text-4xl tracking-tight">{currency(price)}</span>
          <span className={`text-sm ${muted}`}>{t("public:pricingPage.plans.perMonth")}</span>
          {listPrice > price ? (
            <span className={`ml-1 text-sm line-through ${muted}`}>{currency(listPrice)}</span>
          ) : null}
        </div>
        {listPrice > price ? (
          <p
            className={`mt-1 text-xs font-medium ${
              featured ? "text-marketing-accent-soft" : "text-marketing-accent-strong"
            }`}
          >
            {t("public:pricingPage.badges.earlyBird", {
              percent: BERRYON_EARLY_BIRD_DISCOUNT_PERCENT,
            })}
          </p>
        ) : null}
        <p className={`mt-1 min-h-5 text-xs ${muted}`}>
          {billingInterval === "annual"
            ? t("public:pricingPage.plans.billedAnnually", { price: currency(annualTotal) })
            : t("public:pricingPage.plans.billedMonthly")}
          {billingInterval === "annual" && annualSaving > 0
            ? ` · ${t("public:pricingPage.plans.saveYear", { price: currency(annualSaving) })}`
            : ""}
        </p>
      </div>

      <div className={`mt-5 border-t pt-5 ${rule}`}>
        <p className="font-medium text-sm">
          {t("public:pricingPage.plans.creditsPerMonth", {
            count: numberFormat.format(plan.monthlyCredits),
          })}
        </p>
        <p className={`mt-1 text-xs ${muted}`}>
          {t("public:pricingPage.plans.imagesPerMonth", {
            count: numberFormat.format(Math.floor(plan.monthlyCredits / IMAGE_COST_STANDARD)),
          })}
        </p>
      </div>

      <ul className={`mt-5 space-y-2 text-sm ${muted}`}>
        {[
          t("public:pricingPage.plans.storage", { count: numberFormat.format(storageGb) }),
          t("public:pricingPage.plans.concurrency", {
            count: numberFormat.format(entitlements.maxActiveGenerationTasks),
          }),
          t("public:pricingPage.plans.premiumModels"),
          t("public:pricingPage.plans.topUps"),
        ].map((item) => (
          <li className="flex items-start gap-2" key={item}>
            <Check
              className={`mt-0.5 h-4 w-4 shrink-0 ${featured ? "text-marketing-accent-soft" : "text-marketing-accent"}`}
              weight="bold"
            />
            {item}
          </li>
        ))}
      </ul>

      <div className="mt-auto pt-6">
        <Button
          className={`w-full rounded-full ${
            featured ? "bg-background text-foreground hover:bg-background/90" : ""
          }`}
          disabled={pending}
          onClick={onSubscribe}
          size="lg"
        >
          {pending ? t("common:subscription.checkoutLoading") : t("public:pricingPage.plans.cta")}
        </Button>
      </div>
    </article>
  );
}

function ValueSection({ numberFormat, t }: { numberFormat: Intl.NumberFormat; t: T }) {
  const tiles = [
    {
      value: Math.floor(1000 / IMAGE_COST_STANDARD),
      label: t("public:pricingPage.outcomes.standard"),
      icon: Sparkle,
    },
    {
      value: Math.floor(1000 / IMAGE_COST_PREMIUM),
      label: t("public:pricingPage.outcomes.premium"),
      icon: CreditCard,
    },
    {
      value: Math.floor(1000 / GIF_COST),
      label: t("public:pricingPage.outcomes.gif"),
      icon: Lightning,
    },
  ];

  return (
    <section
      aria-labelledby="value-title"
      className="mt-20 rounded-2xl border border-border bg-card p-6 sm:p-10"
    >
      <h2 className="font-serif text-3xl leading-tight" id="value-title">
        {t("public:pricingPage.outcomes.title")}
      </h2>
      <p className="mt-3 max-w-2xl text-muted-foreground leading-7">
        {t("public:pricingPage.outcomes.description")}
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <div className="rounded-xl border border-border bg-background/60 p-5" key={tile.label}>
              <Icon className="h-5 w-5 text-muted-foreground" weight="fill" />
              <p className="mt-4 font-semibold text-3xl tabular-nums tracking-tight">
                {numberFormat.format(tile.value)}
              </p>
              <p className="mt-1 text-muted-foreground text-sm">{tile.label}</p>
            </div>
          );
        })}
      </div>
      <p className="mt-5 text-muted-foreground text-xs">{t("public:pricingPage.outcomes.note")}</p>
    </section>
  );
}

function FaqSection({ t }: { t: T }) {
  const creditItems = (["paymentMethods", "expire", "failure", "refund", "delivery"] as const).map(
    (key) => ({
      answer: t(`common:recharge.faq.${key}A`),
      question: t(`common:recharge.faq.${key}Q`),
    }),
  );
  const planItems = (
    ["monthlyCredits", "modelAccess", "topUps", "planChanges", "storage"] as const
  ).map((key) => ({
    answer: t(`common:subscription.faq.items.${key}.answer`),
    question: t(`common:subscription.faq.items.${key}.question`),
  }));

  return (
    <section aria-labelledby="pricing-faq-title" className="mx-auto mt-20 max-w-3xl">
      <h2 className="font-serif text-3xl leading-tight" id="pricing-faq-title">
        {t("public:pricingPage.faq.title")}
      </h2>
      <h3 className="mt-8 font-medium text-muted-foreground text-sm uppercase tracking-[0.14em]">
        {t("public:pricingPage.faq.creditsGroup")}
      </h3>
      <Accordion className="mt-2 border-border border-t" collapsible type="single">
        {creditItems.map((item, index) => (
          <AccordionItem key={item.question} value={`credits-${index}`}>
            <AccordionTrigger className="text-left font-medium">{item.question}</AccordionTrigger>
            <AccordionContent className="text-muted-foreground leading-7">
              {item.answer}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      <h3 className="mt-10 font-medium text-muted-foreground text-sm uppercase tracking-[0.14em]">
        {t("public:pricingPage.faq.plansGroup")}
      </h3>
      <Accordion className="mt-2 border-border border-t" collapsible type="single">
        {planItems.map((item, index) => (
          <AccordionItem key={item.question} value={`plans-${index}`}>
            <AccordionTrigger className="text-left font-medium">{item.question}</AccordionTrigger>
            <AccordionContent className="text-muted-foreground leading-7">
              {item.answer}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}

function FinalCta({ t }: { t: T }) {
  return (
    <section className="mt-20 overflow-hidden rounded-2xl bg-foreground px-6 py-12 text-background sm:px-10">
      <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-serif text-3xl leading-tight sm:text-4xl">
            {t("public:pricingPage.final.title", { count: SIGNUP_BONUS_CREDITS })}
          </h2>
          <p className="mt-3 max-w-xl text-background/70 leading-7">
            {t("public:pricingPage.final.description")}
          </p>
        </div>
        <Button
          asChild
          className="rounded-full bg-background text-foreground hover:bg-background/90"
          size="lg"
        >
          <a href="/app">{t("public:pricingPage.final.cta")}</a>
        </Button>
      </div>
    </section>
  );
}
