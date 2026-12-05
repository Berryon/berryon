import { ArrowRight, Check, Sparkle } from "@phosphor-icons/react";
import {
  BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT,
  type BerryonSubscriptionPlan,
  GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR,
  getPlanEntitlements,
  getSubscriptionListMonthlyPriceUsd,
  getSubscriptionMonthlyPriceUsd,
  SUBSCRIPTION_BILLING_INTERVALS,
  type SubscriptionBillingInterval,
} from "@repo/shared";
import type { CSSProperties, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { formatCount } from "@/i18n/format";
import {
  DEFAULT_PRO_CAPACITY_PLAN_ID,
  getPlanCapacityLabel,
  PRO_CAPACITY_PLANS,
  type ProCapacityPlanId,
  STARTER_SUBSCRIPTION_PLAN,
} from "./subscription-plan-presentation";
import { PlanPriceNote } from "./subscription-plan-price-note";
import { PlanStat } from "./subscription-plan-stat";
import { EnterpriseContactCard, ValueStrip } from "./subscription-plan-supporting";
import { formatPlanPrice, PlanCreditPill, PriceAmount } from "./subscription-price";

const PAID_PLAN_FEATURE_KEYS = ["creditBasedModels", "topUp"] as const;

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
      <div className="inline-flex rounded-full border border-[var(--subscription-border,rgb(255_255_255/0.1))] bg-[var(--subscription-subtle,rgb(255_255_255/0.04))] p-1 shadow-[var(--subscription-shadow,0_18px_70px_rgba(0,0,0,0.26))]">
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
                  ? "bg-[var(--subscription-selected,#fff)] text-black shadow-[var(--subscription-shadow,0_8px_22px_rgba(255,255,255,0.16))]"
                  : "text-[color:var(--subscription-muted,rgb(255_255_255/0.6))] hover:text-[color:var(--subscription-text,rgb(255_255_255/0.8))]"
              }`}
            >
              <span>{t(`subscription.billing.${interval}`)}</span>
              {interval === "annual" ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    active
                      ? "bg-black text-white"
                      : "bg-[var(--subscription-selected,rgb(255_255_255/0.1))] text-[color:var(--subscription-muted,rgb(255_255_255/0.6))]"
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
  const planTone = highlighted ? "pro" : "starter";

  return (
    <article
      className={`relative flex min-h-[590px] flex-col overflow-hidden rounded-2xl border p-5 transition-[border-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 ${
        highlighted
          ? "border-[var(--subscription-border,rgb(255_255_255/0.25))] [background:var(--subscription-surface,linear-gradient(155deg,rgba(255,221,116,0.09),rgba(9,9,10,0.99)_34%,rgba(5,5,6,0.99)))] shadow-[var(--subscription-shadow,0_24px_90px_rgba(0,0,0,0.28))]"
          : "border-[var(--subscription-border,rgb(142_203_255/0.2))] [background:var(--subscription-surface,linear-gradient(155deg,rgba(105,183,255,0.07),rgba(9,9,10,0.99)_34%,rgba(5,5,6,0.99)))] hover:border-[var(--subscription-border,rgb(142_203_255/0.35))]"
      }`}
    >
      <div
        className={`pointer-events-none absolute inset-x-5 top-0 h-px ${
          highlighted
            ? "[background:var(--subscription-rule,linear-gradient(90deg,transparent,rgba(255,221,116,0.72),transparent))]"
            : "[background:var(--subscription-rule,linear-gradient(90deg,transparent,rgba(142,203,255,0.62),transparent))]"
        }`}
      />

      <div className="flex h-7 items-start justify-between gap-3">
        <span
          className={`text-[10px] font-semibold uppercase tracking-[0.18em] ${
            highlighted
              ? "text-[color:var(--subscription-pro,rgb(232_207_121/0.7))]"
              : "text-[color:var(--subscription-starter,rgb(142_203_255/0.7))]"
          }`}
        >
          {eyebrow}
        </span>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            highlighted
              ? "border border-[var(--subscription-border,rgb(232_207_121/0.3))] bg-[var(--subscription-pro-soft,#e8cf79)] text-black"
              : "border border-[var(--subscription-border,rgb(142_203_255/0.25))] bg-[var(--subscription-starter-soft,rgb(142_203_255/0.1))] text-[color:var(--subscription-starter,#a9d8ff)]"
          }`}
        >
          {badge}
        </span>
      </div>

      <div className="mt-5 min-h-[58px]">
        <h3
          className={`text-xl font-semibold tracking-tight ${
            highlighted
              ? "text-[color:var(--subscription-pro,#f2dc98)]"
              : "text-[color:var(--subscription-starter,#a9d8ff)]"
          }`}
        >
          {name}
        </h3>
        <p className="mt-1 text-sm leading-5 text-[color:var(--subscription-muted,hsl(var(--foreground)/0.6))]">
          {tagline}
        </p>
      </div>

      <div className="mt-4 flex h-16 flex-wrap items-end gap-x-2 gap-y-1">
        <span className="pb-1 text-sm font-medium text-[color:var(--subscription-muted,hsl(var(--foreground)/0.4))] line-through">
          {formatPlanPrice(listPriceUsd, language)}
        </span>
        <span
          className={`text-4xl font-semibold tracking-tight ${
            highlighted
              ? "text-[color:var(--subscription-pro,#f2dc98)]"
              : "text-[color:var(--subscription-starter,#a9d8ff)]"
          }`}
        >
          <PriceAmount priceUsd={priceUsd} language={language} />
        </span>
        <span className="pb-1 text-xs text-[color:var(--subscription-muted,hsl(var(--foreground)/0.5))]">
          {t("subscription.perMonth")}
        </span>
      </div>

      {listPriceUsd > priceUsd ? (
        <div className="mt-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              highlighted
                ? "border-[var(--subscription-border,rgb(232_207_121/0.3))] bg-[var(--subscription-pro-soft,rgba(232,207,121,0.12))] text-[color:var(--subscription-pro,#f2dc98)]"
                : "border-[var(--subscription-border,rgb(142_203_255/0.25))] bg-[var(--subscription-starter-soft,rgba(142,203,255,0.12))] text-[color:var(--subscription-starter,#a9d8ff)]"
            }`}
          >
            <Sparkle className="h-3 w-3 shrink-0" weight="fill" aria-hidden />
            {t("subscription.billing.earlyBirdPrice", {
              percent: BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT,
            })}
          </span>
        </div>
      ) : null}

      <div className="mt-3">
        <PlanPriceNote plan={plan} language={language} highlighted={highlighted} />
      </div>

      {children ? <div className="mt-5">{children}</div> : null}

      <div
        className={`mt-5 grid grid-cols-2 gap-2 rounded-xl border bg-[var(--subscription-subtle,rgb(0_0_0/0.25))] p-3 ${
          highlighted
            ? "border-[var(--subscription-border,rgb(232_207_121/0.15))]"
            : "border-[var(--subscription-border,rgb(142_203_255/0.15))]"
        }`}
      >
        <PlanStat
          label={t("subscription.planStats.credits")}
          value={formatCount(plan.monthlyCredits, language)}
          tone={planTone}
        />
        <PlanStat
          label={t("subscription.planStats.gptImage2")}
          value={t("subscription.gptImages", { count: formatCount(imageCount, language) })}
          tone={planTone}
        />
        <PlanStat
          label={t("subscription.planStats.activeTasks")}
          value={activeTasks}
          tone={planTone}
        />
        <PlanStat
          label={t("subscription.planStats.storage")}
          value={storageValue}
          tone={planTone}
        />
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
            <li
              key={key}
              className="flex gap-2 text-sm leading-5 text-[color:var(--subscription-muted,hsl(var(--foreground)/0.6))]"
            >
              <Check
                className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                  highlighted
                    ? "text-[color:var(--subscription-pro,#e8cf79)]"
                    : "text-[color:var(--subscription-starter,#8ecbff)]"
                }`}
                aria-hidden
              />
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
              ? "border-[var(--subscription-pro-soft,#e8cf79)] bg-[var(--subscription-pro-soft,#e8cf79)] text-black hover:bg-[var(--subscription-pro-hover,#f1dd94)]"
              : "border-[var(--subscription-starter-soft,#8ecbff)] bg-[var(--subscription-starter-soft,#8ecbff)] text-[#07131d] hover:bg-[var(--subscription-starter-hover,#a9d8ff)]"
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
    <div className="rounded-xl border border-[var(--subscription-border,rgb(255_255_255/0.1))] bg-[var(--subscription-subtle,rgb(255_255_255/0.025))] px-4 py-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[color:var(--subscription-muted,rgb(255_255_255/0.45))]">
            {t("subscription.capacity.eyebrow")}
          </p>
          <p className="mt-1 text-sm font-medium text-[color:var(--subscription-text,rgb(255_255_255/0.8))]">
            {t("subscription.capacity.selected", {
              count: formatCount(selectedPlan.monthlyCredits, language),
            })}
          </p>
        </div>
        <Sparkle
          className="h-4 w-4 shrink-0 text-[color:var(--subscription-pro,#e8cf79)]"
          weight="fill"
          aria-hidden
        />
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
              className={`rounded-lg px-1 py-1.5 text-center text-xs font-semibold transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring ${
                active
                  ? "text-[color:var(--subscription-pro,#f3dda0)]"
                  : "text-[color:var(--subscription-muted,rgb(255_255_255/0.35))] hover:text-[color:var(--subscription-muted,rgb(255_255_255/0.65))]"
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
