import {
  BERRYON_SUBSCRIPTION_PLANS,
  CREDIT_PACKAGES,
  getSubscriptionMonthlyPriceUsd,
} from "@repo/shared";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { PricingAssumptionsCard } from "./pricing-assumptions-card";
import {
  DEFAULT_CREDITS_PER_COST_UNIT,
  DEFAULT_EXCHANGE_RATES,
  DEFAULT_MIN_MARGIN,
  type PricingCurrency,
  calculateCostBasis,
  calculatePayAsYouGoRows,
  calculateSubscriptionRows,
  convertCurrency,
  isPricingCurrency,
  parseExchangeRates,
  toNumber,
} from "./pricing-calculator";
import { PricingPackagesCard } from "./pricing-packages-card";
import { editableMoney } from "./pricing-panel-format";
import type { PackageInput, SubscriptionInput } from "./pricing-panel-types";
import { PricingSubscriptionsCard } from "./pricing-subscriptions-card";

const DEFAULT_BILLING_CURRENCY: PricingCurrency = "usd";
const DEFAULT_COST_CURRENCY: PricingCurrency = "usd";
const DEFAULT_NUMERIC_EXCHANGE_RATES = parseExchangeRates(DEFAULT_EXCHANGE_RATES);
const SUBSCRIPTION_PLAN_LABELS: Record<(typeof BERRYON_SUBSCRIPTION_PLANS)[number]["id"], string> =
  {
    starter: "Starter",
    creator: "Creator",
    pro: "Pro",
    studio: "Studio",
  };

const DEFAULT_PACKAGES: PackageInput[] = CREDIT_PACKAGES.map((pkg) => {
  const packageCurrency = isPricingCurrency(pkg.currency) ? pkg.currency : "gbp";
  const convertedPrice = convertCurrency({
    amount: pkg.price / 100,
    from: packageCurrency,
    to: DEFAULT_BILLING_CURRENCY,
    exchangeRates: DEFAULT_NUMERIC_EXCHANGE_RATES,
  });

  return {
    id: pkg.id,
    name: pkg.name.replace(/\s+Pack$/, ""),
    credits: String(pkg.credits),
    price: convertedPrice.toFixed(2),
  };
});

const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionInput[] = BERRYON_SUBSCRIPTION_PLANS.flatMap(
  (plan) => {
    const name = SUBSCRIPTION_PLAN_LABELS[plan.id];
    const monthlyCredits = String(plan.monthlyCredits);

    return [
      {
        id: `${plan.id}-monthly`,
        name: `${name} monthly`,
        monthlyCredits,
        monthlyPrice: getSubscriptionMonthlyPriceUsd(plan, "monthly").toFixed(2),
        welcomeCredits: "0",
      },
      {
        id: `${plan.id}-annual`,
        name: `${name} annual`,
        monthlyCredits,
        monthlyPrice: getSubscriptionMonthlyPriceUsd(plan, "annual").toFixed(2),
        welcomeCredits: "0",
      },
    ];
  },
);

export function PricingPanel() {
  const { i18n } = useTranslation("admin");
  const locale = i18n.resolvedLanguage || "en-US";
  const [creditsPerCostUnit, setCreditsPerCostUnit] = useState(DEFAULT_CREDITS_PER_COST_UNIT);
  const [costCurrency, setCostCurrency] = useState<PricingCurrency>(DEFAULT_COST_CURRENCY);
  const [billingCurrency, setBillingCurrency] = useState<PricingCurrency>(DEFAULT_BILLING_CURRENCY);
  const [exchangeRateInputs, setExchangeRateInputs] = useState(DEFAULT_EXCHANGE_RATES);
  const [packages, setPackages] = useState<PackageInput[]>(DEFAULT_PACKAGES);
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionInput[]>(
    DEFAULT_SUBSCRIPTION_PLANS,
  );

  const exchangeRates = useMemo(() => parseExchangeRates(exchangeRateInputs), [exchangeRateInputs]);

  const costBasis = useMemo(
    () =>
      calculateCostBasis({
        creditsPerCostUnit: toNumber(creditsPerCostUnit),
        costCurrency,
        billingCurrency,
        exchangeRates,
      }),
    [billingCurrency, costCurrency, creditsPerCostUnit, exchangeRates],
  );

  const payAsYouGoRows = useMemo(
    () =>
      calculatePayAsYouGoRows({
        packages: packages.map((p) => ({
          id: p.id,
          name: p.name,
          credits: toNumber(p.credits),
          price: toNumber(p.price),
        })),
        costPerCreditInBillingCurrency: costBasis.costPerCreditInBillingCurrency,
      }),
    [costBasis.costPerCreditInBillingCurrency, packages],
  );

  const subscriptionRows = useMemo(
    () =>
      calculateSubscriptionRows({
        plans: subscriptionPlans.map((plan) => ({
          id: plan.id,
          name: plan.name,
          monthlyCredits: toNumber(plan.monthlyCredits),
          monthlyPrice: toNumber(plan.monthlyPrice),
          welcomeCredits: toNumber(plan.welcomeCredits),
        })),
        payAsYouGoBaselinePerCredit: payAsYouGoRows[0]?.perCredit ?? 0,
        costPerCreditInBillingCurrency: costBasis.costPerCreditInBillingCurrency,
        minMargin: DEFAULT_MIN_MARGIN,
      }),
    [costBasis.costPerCreditInBillingCurrency, payAsYouGoRows, subscriptionPlans],
  );

  function updatePackage(idx: number, field: "credits" | "price", value: string) {
    setPackages((prev) => prev.map((p, i) => (i === idx ? { ...p, [field]: value } : p)));
  }

  function updateSubscriptionPlan(
    idx: number,
    field: "name" | "monthlyCredits" | "monthlyPrice" | "welcomeCredits",
    value: string,
  ) {
    setSubscriptionPlans((prev) =>
      prev.map((plan, i) => (i === idx ? { ...plan, [field]: value } : plan)),
    );
  }

  function handleBillingCurrencyChange(nextCurrency: string) {
    if (!isPricingCurrency(nextCurrency) || nextCurrency === billingCurrency) return;
    setPackages((prev) =>
      prev.map((p) => ({
        ...p,
        price: editableMoney(
          convertCurrency({
            amount: toNumber(p.price),
            from: billingCurrency,
            to: nextCurrency,
            exchangeRates,
          }),
        ),
      })),
    );
    setSubscriptionPlans((prev) =>
      prev.map((plan) => ({
        ...plan,
        monthlyPrice: editableMoney(
          convertCurrency({
            amount: toNumber(plan.monthlyPrice),
            from: billingCurrency,
            to: nextCurrency,
            exchangeRates,
          }),
        ),
      })),
    );
    setBillingCurrency(nextCurrency);
  }

  return (
    <div className="space-y-6">
      <PricingAssumptionsCard
        billingCurrency={billingCurrency}
        costBasis={costBasis}
        costCurrency={costCurrency}
        creditsPerCostUnit={creditsPerCostUnit}
        exchangeRateInputs={exchangeRateInputs}
        locale={locale}
        onBillingCurrencyChange={handleBillingCurrencyChange}
        onCostCurrencyChange={setCostCurrency}
        setCreditsPerCostUnit={setCreditsPerCostUnit}
        setExchangeRateInputs={setExchangeRateInputs}
      />
      <PricingPackagesCard
        billingCurrency={billingCurrency}
        locale={locale}
        packages={packages}
        payAsYouGoRows={payAsYouGoRows}
        updatePackage={updatePackage}
      />
      <PricingSubscriptionsCard
        billingCurrency={billingCurrency}
        locale={locale}
        subscriptionPlans={subscriptionPlans}
        subscriptionRows={subscriptionRows}
        updateSubscriptionPlan={updateSubscriptionPlan}
      />
    </div>
  );
}
