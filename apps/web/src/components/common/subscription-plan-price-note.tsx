import {
  BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT,
  type BerryonSubscriptionPlan,
  getSubscriptionAnnualBillingSavingsUsd,
  getSubscriptionAnnualPriceUsd,
} from "@repo/shared";
import { useTranslation } from "react-i18next";
import { type SubscriptionPriceLanguage, formatPlanPrice } from "./subscription-price";

export function PlanPriceNote({
  plan,
  language,
  highlighted,
}: {
  plan: BerryonSubscriptionPlan;
  language: SubscriptionPriceLanguage;
  highlighted: boolean;
}) {
  const { t } = useTranslation("common");
  const annualSavingsUsd = getSubscriptionAnnualBillingSavingsUsd(plan);
  const annualSavings = formatPlanPrice(annualSavingsUsd, language);
  const annualPrice = formatPlanPrice(getSubscriptionAnnualPriceUsd(plan), language);

  return (
    <div
      className={`flex min-h-[74px] flex-col justify-center gap-1 rounded-xl border px-3 py-2 text-xs ${
        highlighted
          ? "border-white/20 bg-white/[0.08] text-white/85"
          : "border-white/10 bg-white/[0.035] text-foreground/55"
      }`}
    >
      <span className="font-medium leading-5">
        {t("subscription.billing.earlyBirdAnnualSavings", {
          percent: BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT,
          savings: annualSavings,
        })}
      </span>
      <span className="text-foreground/45">
        {t("subscription.billing.annualBilling", { price: annualPrice })}
      </span>
    </div>
  );
}
