import { formatCount } from "@/i18n/format";
import { ArrowRight, Check, EnvelopeSimple, Sparkle } from "@phosphor-icons/react";
import {
  type BerryonSubscriptionPlan,
  GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR,
  SUBSCRIPTION_BILLING_INTERVALS,
  type SubscriptionBillingInterval,
  getPlanEntitlements,
  getSubscriptionListMonthlyPriceUsd,
  getSubscriptionMonthlyPriceUsd,
} from "@repo/shared";
import type { CSSProperties, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  DEFAULT_PRO_CAPACITY_PLAN_ID,
  PRO_CAPACITY_PLANS,
  type ProCapacityPlanId,
  STARTER_SUBSCRIPTION_PLAN,
  getPlanCapacityLabel,
} from "./subscription-plan-presentation";
import { PlanPriceNote } from "./subscription-plan-price-note";
import { PlanStat } from "./subscription-plan-stat";
import { PlanCreditPill, PriceAmount, formatPlanPrice } from "./subscription-price";

const PAID_PLAN_FEATURE_KEYS = ["premiumModels", "topUp"] as const;
const VALUE_STRIP_KEYS = ["sameAccess", "monthlyRefresh", "topUp"] as const;

type PaidSubscriptionPlan = BerryonSubscriptionPlan;

interface SubscriptionPlanChooserProps {
  billingInterval: SubscriptionBillingInterval;
  selectedProPlanId: ProCapacityPlanId;
  onBillingIntervalChange: (billingInterval: SubscriptionBillingInterval) => void;
  onProPlanChange: (planId: ProCapacityPlanId) => void;
  onPaidCta: (plan: PaidSubscriptionPlan) => void;
  checkoutPlanId?: string | null;
}

export function SubscriptionPlanChooser({
  billingInterval,
  selectedProPlanId,
  onBillingIntervalChange,
  onProPlanChange,
  onPaidCta,
  checkoutPlanId = null,
}: SubscriptionPlanChooserProps) {
  const selectedProPlan =
    PRO_CAPACITY_PLANS.find((plan) => plan.id === selectedProPlanId) ??
    PRO_CAPACITY_PLANS.find((plan) => plan.id === DEFAULT_PRO_CAPACITY_PLAN_ID) ??
    PRO_CAPACITY_PLANS[0];

  return (
    <div className="space-y-4">
      <BillingToggle
        billingInterval={billingInterval}
        onBillingIntervalChange={onBillingIntervalChange}
      />
      <div className="grid items-stretch gap-4 lg:grid-cols-3">
        <StarterPlanCard
          plan={STARTER_SUBSCRIPTION_PLAN}
          billingInterval={billingInterval}
          onPaidCta={onPaidCta}
          checkoutPlanId={checkoutPlanId}
        />
        <ProPlanCard
          plan={selectedProPlan}
          billingInterval={billingInterval}
          selectedPlanId={selectedProPlanId}
          onPlanChange={onProPlanChange}
          onPaidCta={onPaidCta}
          checkoutPlanId={checkoutPlanId}
        />
        <EnterpriseContactCard />
      </div>
      <ValueStrip />
    </div>
  );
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

function StarterPlanCard({
  plan,
  billingInterval,
  onPaidCta,
  checkoutPlanId,
}: {
  plan: PaidSubscriptionPlan;
  billingInterval: SubscriptionBillingInterval;
  onPaidCta: (plan: PaidSubscriptionPlan) => void;
  checkoutPlanId: string | null;
}) {
  const { t, i18n } = useTranslation("common");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const priceUsd = getSubscriptionMonthlyPriceUsd(plan, billingInterval);
  const listPriceUsd = getSubscriptionListMonthlyPriceUsd(plan, billingInterval);

  return (
    <PlanOfferCard
      eyebrow={t("subscription.publicPlans.starter.eyebrow")}
      name={t("subscription.publicPlans.starter.name")}
      tagline={t("subscription.publicPlans.starter.tagline")}
      badge={t("subscription.badges.lowCommitment")}
      priceUsd={priceUsd}
      listPriceUsd={listPriceUsd}
      plan={plan}
      language={language}
      highlighted={false}
      ctaLabel={t("subscription.starterCta")}
      onCta={() => onPaidCta(plan)}
      checkoutPlanId={checkoutPlanId}
      creditBasePriceUsd={priceUsd}
    />
  );
}

function ProPlanCard({
  plan,
  billingInterval,
  selectedPlanId,
  onPlanChange,
  onPaidCta,
  checkoutPlanId,
}: {
  plan: PaidSubscriptionPlan;
  billingInterval: SubscriptionBillingInterval;
  selectedPlanId: ProCapacityPlanId;
  onPlanChange: (planId: ProCapacityPlanId) => void;
  onPaidCta: (plan: PaidSubscriptionPlan) => void;
  checkoutPlanId: string | null;
}) {
  const { t, i18n } = useTranslation("common");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const priceUsd = getSubscriptionMonthlyPriceUsd(plan, billingInterval);
  const listPriceUsd = getSubscriptionListMonthlyPriceUsd(plan, billingInterval);
  const starterPriceUsd = getSubscriptionMonthlyPriceUsd(
    STARTER_SUBSCRIPTION_PLAN,
    billingInterval,
  );

  return (
    <PlanOfferCard
      eyebrow={t("subscription.publicPlans.pro.eyebrow")}
      name={t("subscription.publicPlans.pro.name")}
      tagline={t("subscription.publicPlans.pro.tagline")}
      badge={t("subscription.badges.bestValue")}
      priceUsd={priceUsd}
      listPriceUsd={listPriceUsd}
      plan={plan}
      language={language}
      highlighted
      ctaLabel={t("subscription.proCta", { capacity: getPlanCapacityLabel(plan) })}
      onCta={() => onPaidCta(plan)}
      checkoutPlanId={checkoutPlanId}
      creditBasePriceUsd={starterPriceUsd}
    >
      <ProCapacitySlider
        selectedPlanId={selectedPlanId}
        onPlanChange={onPlanChange}
        language={language}
      />
    </PlanOfferCard>
  );
}

function PlanOfferCard({
  eyebrow,
  name,
  tagline,
  badge,
  priceUsd,
  listPriceUsd,
  plan,
  language,
  highlighted,
  ctaLabel,
  onCta,
  checkoutPlanId,
  creditBasePriceUsd,
  children,
}: {
  eyebrow: string;
  name: string;
  tagline: string;
  badge: string;
  priceUsd: number;
  listPriceUsd: number;
  plan: PaidSubscriptionPlan;
  language: "zh-CN" | "en";
  highlighted: boolean;
  ctaLabel: string;
  onCta: () => void;
  checkoutPlanId: string | null;
  creditBasePriceUsd?: number;
  children?: ReactNode;
}) {
  const { t } = useTranslation("common");
  const imageCount = Math.floor(plan.monthlyCredits / GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR);
  const storageValue = `${formatCount(
    getPlanEntitlements(plan.id).workspaceStorageLimitBytes / 1024 ** 3,
    language,
  )} GB`;
  const activeTasks = formatCount(getPlanEntitlements(plan.id).maxActiveGenerationTasks, language);
  const isCheckingOut = checkoutPlanId === plan.id;
  const isCheckoutBlocked = checkoutPlanId !== null && !isCheckingOut;
  const visibleCtaLabel = isCheckingOut ? t("subscription.checkoutLoading") : ctaLabel;

  return (
    <article
      className={`relative flex min-h-[590px] flex-col overflow-hidden rounded-2xl border p-5 transition-[border-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 ${
        highlighted
          ? "border-white/25 bg-[linear-gradient(155deg,rgba(255,221,116,0.09),rgba(9,9,10,0.99)_34%,rgba(5,5,6,0.99))] shadow-[0_24px_90px_rgba(0,0,0,0.28)]"
          : "border-white/10 bg-[#09090a] hover:border-white/20"
      }`}
    >
      {highlighted ? (
        <div className="pointer-events-none absolute inset-x-5 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(255,221,116,0.72),transparent)]" />
      ) : null}

      <div className="flex h-7 items-start justify-between gap-3">
        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">
          {eyebrow}
        </span>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            highlighted
              ? "border border-[#e8cf79]/30 bg-[#e8cf79] text-black"
              : "border border-white/10 bg-white/[0.04] text-white/60"
          }`}
        >
          {badge}
        </span>
      </div>

      <div className="mt-5 min-h-[58px]">
        <h3 className="text-xl font-semibold tracking-tight">{name}</h3>
        <p className="mt-1 text-sm leading-5 text-foreground/60">{tagline}</p>
      </div>

      <div className="mt-4 flex h-16 flex-wrap items-end gap-x-2 gap-y-1">
        <span className="pb-1 text-sm font-medium text-foreground/40 line-through">
          {formatPlanPrice(listPriceUsd, language)}
        </span>
        <span className="text-4xl font-semibold tracking-tight">
          <PriceAmount priceUsd={priceUsd} language={language} />
        </span>
        <span className="pb-1 text-xs text-foreground/50">{t("subscription.perMonth")}</span>
      </div>

      <div className="mt-4">
        <PlanPriceNote plan={plan} language={language} highlighted={highlighted} />
      </div>

      {children ? <div className="mt-5">{children}</div> : null}

      <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/25 p-3">
        <PlanStat
          label={t("subscription.planStats.credits")}
          value={formatCount(plan.monthlyCredits, language)}
        />
        <PlanStat
          label={t("subscription.planStats.gptImage2")}
          value={t("subscription.gptImages", { count: formatCount(imageCount, language) })}
        />
        <PlanStat label={t("subscription.planStats.activeTasks")} value={activeTasks} />
        <PlanStat label={t("subscription.planStats.storage")} value={storageValue} />
      </div>

      <div className="mt-auto pt-6">
        <div className="mb-4 flex min-h-7 items-center">
          <PlanCreditPill
            monthlyCredits={plan.monthlyCredits}
            priceUsd={priceUsd}
            basePriceUsd={creditBasePriceUsd}
          />
        </div>
        <ul className="space-y-2">
          {PAID_PLAN_FEATURE_KEYS.map((key) => (
            <li key={key} className="flex gap-2 text-sm leading-5 text-foreground/60">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/75" aria-hidden />
              <span>{t(`subscription.planFeatures.${key}`)}</span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          disabled={isCheckoutBlocked || isCheckingOut}
          onClick={onCta}
          className={`mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-[background-color,color,border-color] disabled:cursor-wait disabled:opacity-70 ${
            highlighted
              ? "border-[#e8cf79] bg-[#e8cf79] text-black hover:bg-[#f1dd94]"
              : "border-white bg-white text-black hover:bg-white/90"
          }`}
        >
          {visibleCtaLabel}
          <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </article>
  );
}

function ProCapacitySlider({
  selectedPlanId,
  onPlanChange,
  language,
}: {
  selectedPlanId: ProCapacityPlanId;
  onPlanChange: (planId: ProCapacityPlanId) => void;
  language: "zh-CN" | "en";
}) {
  const { t } = useTranslation("common");
  const selectedIndex = Math.max(
    0,
    PRO_CAPACITY_PLANS.findIndex((plan) => plan.id === selectedPlanId),
  );
  const progress = (selectedIndex / (PRO_CAPACITY_PLANS.length - 1)) * 100;
  const selectedPlan = PRO_CAPACITY_PLANS[selectedIndex];
  const style = { "--berryon-slider-progress": `${progress}%` } as CSSProperties;

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.025] px-4 py-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">
            {t("subscription.capacity.eyebrow")}
          </p>
          <p className="mt-1 text-sm font-medium text-white/80">
            {t("subscription.capacity.selected", {
              count: formatCount(selectedPlan.monthlyCredits, language),
            })}
          </p>
        </div>
        <Sparkle className="h-4 w-4 shrink-0 text-[#e8cf79]" weight="fill" aria-hidden />
      </div>
      <input
        type="range"
        min={0}
        max={PRO_CAPACITY_PLANS.length - 1}
        step={1}
        value={selectedIndex}
        onChange={(event) => {
          const nextPlan = PRO_CAPACITY_PLANS[Number(event.target.value)];
          onPlanChange(nextPlan.id as ProCapacityPlanId);
        }}
        aria-label={t("subscription.capacity.ariaLabel")}
        aria-valuetext={t("subscription.capacity.ariaValue", {
          count: formatCount(selectedPlan.monthlyCredits, language),
        })}
        className="berryon-plan-capacity-slider mt-4 w-full"
        style={style}
      />
      <div className="mt-1 grid grid-cols-3 gap-2">
        {PRO_CAPACITY_PLANS.map((capacityPlan) => {
          const active = capacityPlan.id === selectedPlanId;
          return (
            <button
              key={capacityPlan.id}
              type="button"
              aria-pressed={active}
              onClick={() => onPlanChange(capacityPlan.id as ProCapacityPlanId)}
              className={`rounded-lg px-1 py-1.5 text-center text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                active ? "text-[#f3dda0]" : "text-white/35 hover:text-white/65"
              }`}
            >
              {getPlanCapacityLabel(capacityPlan)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function EnterpriseContactCard() {
  const { t } = useTranslation("common");
  const featureKeys = ["customCredits", "training", "support"] as const;

  return (
    <article className="flex min-h-[590px] flex-col rounded-2xl border border-white/10 bg-[#09090a] p-5 transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-white/20">
      <div className="flex h-7 items-start justify-between gap-3">
        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">
          {t("subscription.enterprise.eyebrow")}
        </span>
        <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-semibold text-white/60">
          {t("subscription.badges.custom")}
        </span>
      </div>
      <div className="mt-5 min-h-[58px]">
        <h3 className="text-xl font-semibold tracking-tight">
          {t("subscription.enterprise.title")}
        </h3>
        <p className="mt-1 text-sm leading-5 text-foreground/60">
          {t("subscription.enterprise.subtitle")}
        </p>
      </div>
      <div className="mt-8 border-y border-white/10 py-6">
        <p className="text-4xl font-semibold tracking-tight">
          {t("subscription.enterprise.letsTalk")}
        </p>
        <p className="mt-2 text-sm text-foreground/50">
          {t("subscription.enterprise.customTerms")}
        </p>
      </div>
      <ul className="mt-8 space-y-5">
        {featureKeys.map((key) => (
          <li key={key} className="flex gap-3">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-white/75" aria-hidden />
            <div>
              <div className="text-sm font-medium text-white/80">
                {t(`subscription.enterprise.items.${key}.label`)}
              </div>
              <div className="mt-1 text-xs leading-5 text-white/45">
                {t(`subscription.enterprise.items.${key}.body`)}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <a
        href="mailto:hello@berryon.art?subject=Berryon%20Enterprise%20plan"
        className="mt-auto inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-4 text-sm font-semibold text-white transition-colors hover:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("subscription.enterprise.cta")}
        <EnvelopeSimple className="h-4 w-4" aria-hidden />
      </a>
    </article>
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
