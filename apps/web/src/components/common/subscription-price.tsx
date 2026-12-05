import { BERRYON_SUBSCRIPTION_PLANS } from "@repo/shared";
import { useTranslation } from "react-i18next";

export type SubscriptionPriceLanguage = "zh-CN" | "en";

const CREDIT_VALUE_BASE_PLAN =
  BERRYON_SUBSCRIPTION_PLANS.find((plan) => plan.id === "starter") ?? BERRYON_SUBSCRIPTION_PLANS[0];

export function getCreditValueDiscountPercent(
  priceUsd: number,
  monthlyCredits: number,
  basePriceUsd = CREDIT_VALUE_BASE_PLAN.monthlyPriceUsd,
) {
  if (monthlyCredits <= 0) return 0;

  const baseCreditRate = basePriceUsd / CREDIT_VALUE_BASE_PLAN.monthlyCredits;
  const creditRate = priceUsd / monthlyCredits;

  return Math.max(0, Math.round((1 - creditRate / baseCreditRate) * 100));
}

function formatUsdAmount(priceUsd: number, language: SubscriptionPriceLanguage) {
  const locale = language === "zh-CN" ? "zh-CN" : "en-US";
  const cents = Math.round(priceUsd * 100) % 100;

  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: cents === 0 ? 0 : 2,
    maximumFractionDigits: cents === 0 ? 0 : 2,
  }).format(priceUsd);
}

export function formatPlanPrice(priceUsd: number, language: SubscriptionPriceLanguage) {
  return `$${formatUsdAmount(priceUsd, language)}`;
}

export function PlanCreditPill({
  monthlyCredits,
  priceUsd,
  basePriceUsd,
}: {
  monthlyCredits: number;
  priceUsd: number | null;
  basePriceUsd?: number;
}) {
  const { t } = useTranslation("common");
  const discountPercent =
    priceUsd === null ? 0 : getCreditValueDiscountPercent(priceUsd, monthlyCredits, basePriceUsd);

  if (priceUsd !== null && discountPercent <= 0) return null;

  return (
    <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--subscription-border,rgb(255_255_255/0.1))] bg-[var(--subscription-subtle,rgb(0_0_0/0.2))] px-2.5 py-1 text-xs font-medium text-[color:var(--subscription-muted,hsl(var(--foreground)/0.6))]">
      {priceUsd === null
        ? t("subscription.free.planPill")
        : t("subscription.creditDiscount", { percent: discountPercent })}
    </div>
  );
}

function getGlyphWidth(glyph: string) {
  if (glyph === ",") return "w-[0.34em]";
  if (glyph === ".") return "w-[0.24em]";
  return "w-[0.62em]";
}

function RollingPriceGlyphs({ value }: { value: string }) {
  return (
    <span className="inline-flex overflow-hidden align-baseline tabular-nums" aria-hidden>
      {Array.from(value).map((glyph, index) => (
        <span
          key={`${value}-${index}-${glyph}`}
          className={`inline-block overflow-hidden leading-none ${getGlyphWidth(glyph)}`}
        >
          <span className="berryon-price-roll-char block text-center">{glyph}</span>
        </span>
      ))}
    </span>
  );
}

export function PriceAmount({
  priceUsd,
  language,
}: {
  priceUsd: number;
  language: SubscriptionPriceLanguage;
}) {
  const value = formatUsdAmount(priceUsd, language);
  const label = `$${value}`;

  return (
    <span className="inline-flex items-baseline font-semibold leading-none tracking-tight">
      <span className="sr-only">{label}</span>
      <span aria-hidden>$</span>
      <RollingPriceGlyphs value={value} />
    </span>
  );
}
