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
import { ROUTES } from "@/lib/routes";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import { useSubscriptionStore } from "@/stores/use-subscription-store";
import { ArrowRight, Check, EnvelopeSimple } from "@phosphor-icons/react";
import {
  BERRYON_SUBSCRIPTION_PLANS,
  GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR,
  SUBSCRIPTION_BILLING_INTERVALS,
  type SubscriptionBillingInterval,
  getMembershipEntitlements,
  getSubscriptionAnnualPriceUsd,
  getSubscriptionDiscountPercent,
  getSubscriptionMonthlyPriceUsd,
} from "@repo/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { PlanMatrix } from "./subscription-dialog-comparison";
import { PriceAmount, formatPlanPrice } from "./subscription-price";

const FREE_PLAN_CARD = {
  id: "free",
  monthlyPriceUsd: 0,
  monthlyCredits: 0,
  featureKeys: ["freeModels", "freeQueue"],
  visual: "free",
} as const;

const PAID_PLAN_FEATURE_KEYS = ["premiumModels", "topUp"] as const;

const VALUE_STRIP_KEYS = ["sameAccess", "monthlyRefresh", "topUp"] as const;

type PaidSubscriptionPlan = (typeof BERRYON_SUBSCRIPTION_PLANS)[number];

type DisplaySubscriptionPlan =
  | typeof FREE_PLAN_CARD
  | (PaidSubscriptionPlan & {
      featureKeys: typeof PAID_PLAN_FEATURE_KEYS;
      visual: PaidSubscriptionPlan["id"];
    });

const SUBSCRIPTION_DISPLAY_PLANS: DisplaySubscriptionPlan[] = [
  FREE_PLAN_CARD,
  ...BERRYON_SUBSCRIPTION_PLANS.map((plan) => ({
    ...plan,
    featureKeys: PAID_PLAN_FEATURE_KEYS,
    visual: plan.id,
  })),
];

const PLAN_CARD_CLASSES: Record<DisplaySubscriptionPlan["visual"], string> = {
  free: "border-white/10 bg-white/[0.018] opacity-60",
  starter: "border-white/10 bg-[#09090a] hover:border-white/20",
  pro: "border-white/20 bg-[linear-gradient(155deg,rgba(113,82,255,0.18),rgba(9,9,12,0.98)_34%,rgba(5,5,6,0.99))] shadow-[0_24px_90px_rgba(88,80,220,0.12)]",
  studio: "border-white/10 bg-[#09090a] hover:border-white/20",
};

function isFreePlan(plan: DisplaySubscriptionPlan): plan is typeof FREE_PLAN_CARD {
  return plan.id === "free";
}

export function SubscriptionDialog() {
  const { isOpen, close } = useSubscriptionStore();
  const { data: session } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation("common");
  const [billingInterval, setBillingInterval] = useState<SubscriptionBillingInterval>("monthly");
  const [checkoutPlanId, setCheckoutPlanId] = useState<string | null>(null);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";

  const handleOpenRecharge = () => {
    close();
    openRechargeDialog();
  };

  const handleStartSubscription = async (plan: PaidSubscriptionPlan) => {
    if (checkoutPlanId) return;

    if (!session) {
      const loginReturnLocation =
        location.pathname === ROUTES.LOGIN
          ? { pathname: ROUTES.HOME, search: "", hash: "" }
          : location;
      close();
      navigate(ROUTES.LOGIN, { state: { from: loginReturnLocation } });
      return;
    }

    setCheckoutPlanId(plan.id);
    try {
      const returnPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      const response = await api.api.checkout.subscription.$post({
        json: {
          tier: plan.tier,
          interval: billingInterval,
          returnPath: returnPath.startsWith("/") ? returnPath : "/",
        },
      });
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || t("subscription.checkoutFailed"));
      }
      window.location.assign(json.data.checkoutUrl);
    } catch (error) {
      setCheckoutPlanId(null);
      toast.error(error instanceof Error ? error.message : t("subscription.checkoutFailed"));
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && close()}>
      <DialogContent
        className="max-h-[94vh] w-[calc(100vw-1rem)] max-w-[1320px] overflow-hidden border-white/10 bg-[#050506] p-0 text-foreground shadow-[0_44px_140px_rgba(0,0,0,0.76)] sm:w-[min(98vw,1320px)] sm:max-w-[1320px]"
        srTitle={t("subscription.title")}
        srDescription={t("subscription.subtitle")}
      >
        <div
          className="max-h-[94vh] overflow-y-auto"
          style={{
            background:
              "linear-gradient(180deg, rgba(255,255,255,0.035) 0%, rgba(255,255,255,0.012) 24%, rgba(5,5,6,1) 58%), #050506",
          }}
        >
          <DialogHeader className="relative overflow-hidden border-b border-white/10 px-5 py-7 text-center sm:px-8 lg:px-10">
            <div className="mx-auto max-w-3xl">
              <div className="text-[11px] font-medium uppercase tracking-[0.2em] text-white/45">
                {t("subscription.eyebrow")}
              </div>
              <DialogTitle className="mt-3 font-serif text-2xl font-normal leading-tight tracking-tight text-foreground sm:text-4xl">
                {t("subscription.title")}
              </DialogTitle>
              <DialogDescription className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-white/55">
                {t("subscription.subtitle")}
              </DialogDescription>
            </div>
          </DialogHeader>

          <div className="space-y-8 px-5 py-6 sm:px-8 lg:px-10">
            <section className="space-y-4" aria-label={t("subscription.sections.plans.title")}>
              <BillingToggle
                billingInterval={billingInterval}
                onBillingIntervalChange={setBillingInterval}
              />
              <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
                {SUBSCRIPTION_DISPLAY_PLANS.map((plan) => (
                  <SubscriptionPlanCard
                    key={plan.id}
                    plan={plan}
                    language={language}
                    billingInterval={billingInterval}
                    onFreeCta={close}
                    onPaidCta={handleStartSubscription}
                    checkoutPlanId={checkoutPlanId}
                  />
                ))}
              </div>
              <ValueStrip />
              <EnterpriseContactCard />
            </section>

            <section className="space-y-4">
              <SectionHeading
                eyebrow={t("subscription.sections.planMatrix.eyebrow")}
                title={t("subscription.sections.planMatrix.title")}
                subtitle={t("subscription.sections.planMatrix.subtitle")}
              />
              <PlanMatrix language={language} billingInterval={billingInterval} />
            </section>
          </div>

          <footer className="flex flex-col gap-3 border-t border-white/10 bg-black/20 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
            <p className="text-xs leading-relaxed text-foreground/50">
              {t("subscription.footerNote")}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={handleOpenRecharge}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-4 text-sm font-medium text-foreground transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t("subscription.topUpCta")}
              </button>
            </div>
          </footer>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function formatStorageLimit(bytes: number, language: "zh-CN" | "en") {
  return `${formatCount(bytes / 1024 / 1024 / 1024, language)} GB`;
}

function BillingToggle({
  billingInterval,
  onBillingIntervalChange,
}: {
  billingInterval: SubscriptionBillingInterval;
  onBillingIntervalChange: (billingInterval: SubscriptionBillingInterval) => void;
}) {
  const { t } = useTranslation("common");

  return (
    <div className="flex justify-center">
      <div className="inline-flex rounded-full border border-white/10 bg-white/[0.04] p-1 shadow-[0_18px_70px_rgba(0,0,0,0.26)]">
        {SUBSCRIPTION_BILLING_INTERVALS.map((interval) => {
          const active = billingInterval === interval;

          return (
            <button
              key={interval}
              type="button"
              aria-pressed={active}
              onClick={() => onBillingIntervalChange(interval)}
              className={`flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors ${
                active
                  ? "bg-white text-black shadow-[0_8px_22px_rgba(255,255,255,0.16)]"
                  : "text-white/60 hover:text-white/80"
              }`}
            >
              <span>{t(`subscription.billing.${interval}`)}</span>
              {interval === "annual" ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    active ? "bg-black text-white" : "bg-white/10 text-white/60"
                  }`}
                >
                  {t("subscription.billing.annualBadge")}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function EnterpriseContactCard() {
  const { t } = useTranslation("common");

  return (
    <article className="rounded-2xl border border-white/10 bg-black/20 px-4 py-4 sm:px-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">
            {t("subscription.enterprise.eyebrow")}
          </div>
          <h3 className="mt-1 text-lg font-semibold tracking-tight text-foreground">
            {t("subscription.enterprise.title")}
          </h3>
          <p className="mt-1 text-sm leading-6 text-foreground/60">
            {t("subscription.enterprise.subtitle")}
          </p>
        </div>
        <a
          href="mailto:hello@berryon.art?subject=Berryon%20Enterprise%20plan"
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-black transition-[background-color,transform] duration-200 hover:-translate-y-0.5 hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("subscription.enterprise.cta")}
          <EnvelopeSimple className="h-4 w-4" aria-hidden />
        </a>
      </div>
    </article>
  );
}

function SectionHeading({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">
          {eyebrow}
        </div>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-foreground">{title}</h2>
      </div>
      <p className="max-w-xl text-sm leading-6 text-foreground/60">{subtitle}</p>
    </div>
  );
}

function ValueStrip() {
  const { t } = useTranslation("common");

  return (
    <div className="grid gap-2 rounded-2xl border border-white/10 bg-white/[0.025] p-2 md:grid-cols-3">
      {VALUE_STRIP_KEYS.map((key) => (
        <div key={key} className="flex items-center gap-2 rounded-xl px-3 py-2">
          <Check className="h-3.5 w-3.5 shrink-0 text-white/75" aria-hidden />
          <span className="text-sm font-medium text-white/75">
            {t(`subscription.valueStrip.${key}`)}
          </span>
        </div>
      ))}
    </div>
  );
}

function SubscriptionPlanCard({
  plan,
  language,
  billingInterval,
  onFreeCta,
  onPaidCta,
  checkoutPlanId,
}: {
  plan: DisplaySubscriptionPlan;
  language: "zh-CN" | "en";
  billingInterval: SubscriptionBillingInterval;
  onFreeCta: () => void;
  onPaidCta: (plan: PaidSubscriptionPlan) => void;
  checkoutPlanId: string | null;
}) {
  const { t } = useTranslation("common");
  const imageCount = Math.floor(plan.monthlyCredits / GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR);
  const freePlan = isFreePlan(plan);
  const paidPlan = freePlan ? null : plan;
  const annualBilling = paidPlan !== null && billingInterval === "annual";
  const priceUsd = paidPlan ? getSubscriptionMonthlyPriceUsd(paidPlan, billingInterval) : 0;
  const planPrice = freePlan ? t("subscription.free.price") : formatPlanPrice(priceUsd, language);
  const planPill = freePlan
    ? t("subscription.free.planPill")
    : t("subscription.planPill", { count: formatCount(plan.monthlyCredits, language) });
  const creditValue = freePlan
    ? t("subscription.free.creditsValue")
    : formatCount(plan.monthlyCredits, language);
  const outputValue = freePlan
    ? t("subscription.free.outputValue")
    : t("subscription.gptImages", {
        count: formatCount(imageCount, language),
      });
  const storageValue = formatStorageLimit(
    getMembershipEntitlements(plan.id).workspaceStorageLimitBytes,
    language,
  );
  const annualPrice = paidPlan
    ? formatPlanPrice(getSubscriptionAnnualPriceUsd(paidPlan), language)
    : "";
  const monthlyPrice = paidPlan ? formatPlanPrice(paidPlan.monthlyPriceUsd, language) : "";
  const annualSavingsUsd = paidPlan
    ? paidPlan.monthlyPriceUsd * 12 - getSubscriptionAnnualPriceUsd(paidPlan)
    : 0;
  const annualSavings = paidPlan ? formatPlanPrice(annualSavingsUsd, language) : "";
  const discountPercent = paidPlan ? getSubscriptionDiscountPercent(paidPlan) : 0;
  const isCheckingOut = checkoutPlanId === plan.id;
  const isCheckoutBlocked = checkoutPlanId !== null && !isCheckingOut;
  let ctaLabel = t("subscription.planCta");
  if (freePlan) {
    ctaLabel = t("subscription.free.cta");
  } else if (isCheckingOut) {
    ctaLabel = t("subscription.checkoutLoading");
  }

  return (
    <article
      className={`relative flex h-full min-h-[430px] flex-col overflow-hidden rounded-2xl border p-4 transition-[border-color,transform,box-shadow,opacity] duration-200 hover:-translate-y-0.5 sm:p-5 ${PLAN_CARD_CLASSES[plan.visual]}`}
    >
      {plan.visual === "pro" ? (
        <div className="pointer-events-none absolute inset-x-5 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.62),transparent)]" />
      ) : null}

      <div className="flex items-start justify-between gap-4">
        <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">
          {t(`subscription.planLabels.${plan.id}`)}
        </div>
        <div className="flex max-w-[68%] flex-wrap items-center justify-end gap-2">
          {plan.visual === "pro" ? (
            <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-black">
              {t("subscription.badges.bestValue")}
            </span>
          ) : null}
          {plan.visual === "pro" ? (
            <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-xs font-medium text-foreground/70">
              {t("subscription.badges.popular")}
            </span>
          ) : null}
          <div className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-xs font-medium text-foreground/60">
            {planPill}
          </div>
        </div>
      </div>

      <div className="mt-4">
        <h3 className="text-lg font-semibold">{t(`subscription.plans.${plan.id}.name`)}</h3>
        <p className="mt-1 text-sm leading-5 text-foreground/60">
          {t(`subscription.plans.${plan.id}.tagline`)}
        </p>
      </div>

      <div className="mt-5 space-y-4">
        <div className="flex flex-wrap items-end gap-x-2 gap-y-1">
          {annualBilling ? (
            <span className="pb-1 text-sm font-medium text-foreground/40 line-through">
              {monthlyPrice}
            </span>
          ) : null}
          <span className="text-4xl font-semibold tracking-tight">
            {freePlan ? planPrice : <PriceAmount priceUsd={priceUsd} language={language} />}
          </span>
          {freePlan ? null : (
            <span className="pb-1 text-xs text-foreground/50">{t("subscription.perMonth")}</span>
          )}
        </div>
        {paidPlan ? (
          <div
            className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
              plan.visual === "pro"
                ? "border-white/20 bg-white/[0.08] text-white/85"
                : "border-white/10 bg-white/[0.035] text-foreground/55"
            }`}
          >
            {plan.visual === "pro" ? (
              <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-black">
                {t("subscription.badges.bestValue")}
              </span>
            ) : null}
            <span className="font-medium">
              {annualBilling
                ? t("subscription.billing.annualActiveSavings", {
                    percent: discountPercent,
                    savings: annualSavings,
                  })
                : t("subscription.billing.annualSavings", { savings: annualSavings })}
            </span>
            {annualBilling ? (
              <span className="text-foreground/45">
                {t("subscription.billing.annualBilling", { price: annualPrice })}
              </span>
            ) : null}
          </div>
        ) : null}
        <div className="grid gap-2 rounded-xl border border-white/10 bg-black/25 p-3">
          <PlanStat label={t("subscription.planStats.credits")} value={creditValue} />
          <PlanStat label={t("subscription.planStats.gptImage2")} value={outputValue} />
          <PlanStat label={t("subscription.planStats.storage")} value={storageValue} />
        </div>
      </div>

      <div className="mt-auto pt-6">
        <ul className="space-y-2">
          {plan.featureKeys.map((key) => (
            <li key={key} className="flex gap-2 text-sm leading-5 text-foreground/60">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/75" aria-hidden />
              <span>{t(`subscription.planFeatures.${key}`)}</span>
            </li>
          ))}
        </ul>

        <button
          type="button"
          disabled={isCheckoutBlocked || isCheckingOut}
          onClick={freePlan ? onFreeCta : paidPlan ? () => onPaidCta(paidPlan) : undefined}
          className={`mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border px-4 text-sm font-medium ${
            freePlan
              ? "border-white/10 bg-white/[0.035] text-foreground transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              : "border-white bg-white text-black transition-colors hover:bg-white/90 disabled:cursor-wait disabled:opacity-70"
          }`}
        >
          {ctaLabel}
          <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </article>
  );
}

function PlanStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-white/[0.025] px-3 py-2">
      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">
        {label}
      </div>
      <div className="mt-1 text-sm font-medium text-foreground">{value}</div>
    </div>
  );
}
