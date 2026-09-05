import { Sparkle } from "@phosphor-icons/react";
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
      className={`relative flex min-h-[88px] flex-col justify-center gap-1.5 overflow-hidden rounded-xl border px-3 py-2 text-xs ${
        highlighted
          ? "border-[var(--subscription-border,rgb(255_255_255/0.25))] [background:var(--subscription-pro-soft,linear-gradient(135deg,rgba(255,255,255,0.14),rgba(255,255,255,0.055)))] text-[color:var(--subscription-text,rgb(255_255_255/0.85))] shadow-[var(--subscription-shadow,inset_0_1px_0_rgba(255,255,255,0.12))]"
          : "border-[var(--subscription-border,rgb(142_203_255/0.15))] [background:var(--subscription-starter-soft,linear-gradient(135deg,rgba(142,203,255,0.08),rgba(255,255,255,0.02)))] text-[color:var(--subscription-starter,rgb(184_221_255/0.75))]"
      }`}
    >
      <div className="pointer-events-none absolute inset-x-3 top-0 h-px [background:var(--subscription-rule,linear-gradient(90deg,transparent,rgba(255,255,255,0.58),transparent))]" />
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex min-w-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
            highlighted
              ? "border-[var(--subscription-border,rgb(255_255_255/0.25))] bg-[var(--subscription-selected,#fff)] text-black"
              : "border-[var(--subscription-border,rgb(142_203_255/0.2))] bg-[var(--subscription-starter-soft,rgb(142_203_255/0.1))] text-[color:var(--subscription-starter,#b8ddff)]"
          }`}
        >
          <Sparkle className="h-3 w-3 shrink-0" weight="fill" aria-hidden />
          <span className="truncate">{t("subscription.billing.earlyAccessBadge")}</span>
        </span>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
            highlighted
              ? "bg-[var(--subscription-selected,rgb(255_255_255/0.12))] text-[color:var(--subscription-text,#fff)]"
              : "bg-[var(--subscription-starter-soft,#8ecbff)] text-[#07131d]"
          }`}
        >
          {t("subscription.billing.earlyBirdDiscount", {
            percent: BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT,
          })}
        </span>
      </div>
      <span className="font-medium leading-5">
        {t("subscription.billing.earlyBirdAnnualSavings", {
          savings: annualSavings,
        })}
      </span>
      <span className="text-[color:var(--subscription-muted,hsl(var(--foreground)/0.45))]">
        {t("subscription.billing.annualBilling", { price: annualPrice })}
      </span>
    </div>
  );
}
