import {
  BERRYON_EARLY_BIRD_DISCOUNT_PERCENT,
  BERRYON_SUBSCRIPTION_PLANS,
  CREDIT_PACKAGES,
  getSubscriptionMonthlyPriceUsd,
  SIGNUP_BONUS_CREDITS,
} from "@repo/shared";
import { Button } from "@/components/ui/button";
import { getLocalizedPublicPath } from "@/lib/public-locale";
import { homePricingCopy } from "../../../marketing/data/locales/home-pricing";
import {
  localeDateFormat,
  localeHtmlLang,
  type MarketingLocale,
} from "../../../marketing/lib/i18n";

const starterPack = CREDIT_PACKAGES.find((pack) => pack.id === "starter");
const starterPlan = BERRYON_SUBSCRIPTION_PLANS.find((plan) => plan.id === "starter");

export function HomePricingSummary({ locale }: { locale: MarketingLocale }) {
  if (!starterPack || !starterPlan) {
    throw new Error("Homepage pricing requires the Starter credit pack and subscription plan.");
  }

  const copy = homePricingCopy[locale];
  const numbers = new Intl.NumberFormat(localeDateFormat[locale]);
  const currency = new Intl.NumberFormat(localeDateFormat[locale], {
    style: "currency",
    currency: "USD",
    currencyDisplay: "code",
  });

  return (
    <section
      id="home-pricing"
      aria-labelledby="home-pricing-heading"
      lang={localeHtmlLang[locale]}
      className="mx-auto w-full max-w-6xl scroll-mt-24 px-4 py-16 md:px-6 md:py-24"
    >
      <h2
        id="home-pricing-heading"
        className="text-balance font-serif text-3xl leading-tight md:text-4xl"
      >
        {copy.heading}
      </h2>
      <p className="mt-4 text-muted-foreground leading-7">{copy.description}</p>

      <div className="mt-8 grid gap-4 md:grid-cols-2 md:gap-6">
        <article className="flex flex-col rounded-xl border border-border bg-card p-6 sm:p-8">
          <h3 className="text-xl font-medium">{copy.creditPackTitle}</h3>
          <p className="mt-6 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-sm text-muted-foreground">{copy.from}</span>
            <span className="text-3xl font-semibold tracking-tight">
              {currency.format(starterPack.price / 100)}
            </span>
            <span className="text-sm text-muted-foreground">{copy.oneTime}</span>
          </p>
          <p className="mt-3 font-medium">
            {copy.permanentCredits(numbers.format(starterPack.credits))}
          </p>
          <ul className="mt-4 space-y-2 text-sm text-muted-foreground leading-6">
            <li>{copy.noRenewal}</li>
            <li>{copy.creditPackLimit}</li>
          </ul>
          <div className="mt-auto pt-6">
            <Button asChild size="lg" className="w-full">
              <a href={getLocalizedPublicPath("/pricing?tab=credits", locale)}>
                {copy.creditPackAction}
              </a>
            </Button>
          </div>
        </article>

        <article className="flex flex-col rounded-xl border border-border bg-card p-6 sm:p-8">
          <h3 className="text-xl font-medium">{copy.subscriptionTitle}</h3>
          <p className="mt-6 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-sm text-muted-foreground">{copy.from}</span>
            <span className="text-3xl font-semibold tracking-tight">
              {currency.format(getSubscriptionMonthlyPriceUsd(starterPlan, "monthly"))}
            </span>
            <span className="text-sm text-muted-foreground">{copy.perMonth}</span>
          </p>
          <p className="mt-3 font-medium">
            {copy.monthlyCredits(numbers.format(starterPlan.monthlyCredits))}
          </p>
          <ul className="mt-4 space-y-2 text-sm text-muted-foreground leading-6">
            <li>{copy.memberBenefits}</li>
            <li>{copy.subscriptionTerms}</li>
          </ul>
          <div className="mt-auto pt-6">
            <Button asChild variant="outline" size="lg" className="w-full">
              <a href={getLocalizedPublicPath("/pricing?tab=subscription", locale)}>
                {copy.subscriptionAction}
              </a>
            </Button>
          </div>
        </article>
      </div>

      <div className="mt-6 space-y-1 text-sm text-muted-foreground leading-6">
        <p>{copy.signupNote(numbers.format(SIGNUP_BONUS_CREDITS))}</p>
        {BERRYON_EARLY_BIRD_DISCOUNT_PERCENT > 0 && (
          <p>
            {copy.earlyBirdNote(
              new Intl.NumberFormat(localeDateFormat[locale], { style: "percent" }).format(
                BERRYON_EARLY_BIRD_DISCOUNT_PERCENT / 100,
              ),
            )}
          </p>
        )}
      </div>
    </section>
  );
}
