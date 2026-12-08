import { Check, CreditCard, Lightning, Sparkle } from "@phosphor-icons/react";
import {
  BERRYON_MIN_TOPUP_USD,
  BERRYON_TOPUP_FEE_RATE,
  BERRYON_TOPUP_FIXED_FEE_USD,
  formatBalanceUsd,
  formatCostUsd,
  quoteImageMicroUsd,
  quoteVideoMicroUsd,
  SIGNUP_BONUS_MICRO_USD,
} from "@repo/shared";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { RechargePricingContent } from "@/components/common/recharge-dialog";
import { Button } from "@/components/ui/button";

type T = TFunction<["public", "common"]>;

const EXAMPLE_PRICES = [
  {
    key: "standardImage",
    icon: Sparkle,
    microUsd: quoteImageMicroUsd({ modelId: "nano-banana-2", imageSize: "1K" }).microUsd,
  },
  {
    key: "premiumImage",
    icon: CreditCard,
    microUsd: quoteImageMicroUsd({ modelId: "nano-banana-pro", imageSize: "2K" }).microUsd,
  },
  {
    key: "video",
    icon: Lightning,
    microUsd: quoteVideoMicroUsd({ modelId: "seedance-2.0", resolution: "720p", duration: 5 })
      .microUsd,
  },
] as const;

/** Public pricing: one pay-as-you-go top-up, charged at supplier list prices. */
export function PricingPage() {
  const { t } = useTranslation(["public", "common"]);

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
          {t("public:pricingPage.hero.description", {
            min: `$${BERRYON_MIN_TOPUP_USD}`,
            feePercent: (BERRYON_TOPUP_FEE_RATE * 100).toFixed(1),
            fixedFee: `$${BERRYON_TOPUP_FIXED_FEE_USD.toFixed(2)}`,
          })}
        </p>
        <ul className="mx-auto mt-8 flex max-w-4xl flex-wrap items-center justify-center gap-x-7 gap-y-2 text-muted-foreground text-sm">
          {[
            t("public:pricingPage.trust.signupBalance", {
              amount: formatBalanceUsd(SIGNUP_BONUS_MICRO_USD),
            }),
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

      <section
        aria-labelledby="top-up-title"
        className="mx-auto mt-10 max-w-3xl overflow-hidden rounded-2xl border border-border bg-card"
        id="top-up"
      >
        <h2 className="sr-only" id="top-up-title">
          {t("public:pricingPage.topUp.title")}
        </h2>
        <RechargePricingContent />
      </section>

      <ExamplesSection t={t} />
      <FinalCta t={t} />
    </div>
  );
}

function ExamplesSection({ t }: { t: T }) {
  return (
    <section
      aria-labelledby="examples-title"
      className="mt-20 rounded-2xl border border-border bg-card p-6 sm:p-10"
    >
      <h2 className="font-serif text-3xl leading-tight" id="examples-title">
        {t("public:pricingPage.examples.title")}
      </h2>
      <p className="mt-3 max-w-2xl text-muted-foreground leading-7">
        {t("public:pricingPage.examples.description")}
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {EXAMPLE_PRICES.map((example) => {
          const Icon = example.icon;
          return (
            <div className="rounded-xl border border-border bg-background/60 p-5" key={example.key}>
              <Icon className="h-5 w-5 text-muted-foreground" weight="fill" />
              <p className="mt-4 font-semibold text-3xl tabular-nums tracking-tight">
                {formatCostUsd(example.microUsd)}
              </p>
              <p className="mt-1 text-muted-foreground text-sm">
                {t(`public:pricingPage.examples.${example.key}`)}
              </p>
            </div>
          );
        })}
      </div>
      <p className="mt-5 text-muted-foreground text-xs">{t("public:pricingPage.examples.note")}</p>
    </section>
  );
}

function FinalCta({ t }: { t: T }) {
  return (
    <section className="mt-20 overflow-hidden rounded-2xl bg-foreground px-6 py-12 text-background sm:px-10">
      <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-serif text-3xl leading-tight sm:text-4xl">
            {t("public:pricingPage.final.title", {
              amount: formatBalanceUsd(SIGNUP_BONUS_MICRO_USD),
            })}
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
