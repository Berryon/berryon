import { formatPlanPrice } from "@/components/common/subscription-price";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCount, formatCurrency } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import { openSubscriptionDialog } from "@/stores/use-subscription-store";
import { ArrowRight, Check, Coins, Lightning } from "@phosphor-icons/react";
import {
  BERRYON_EARLY_BIRD_DISCOUNT_PERCENT,
  BERRYON_SUBSCRIPTION_PLANS,
  CREDIT_PACKAGES,
  getPlanEntitlements,
  getSubscriptionListMonthlyPriceUsd,
  getSubscriptionMonthlyPriceUsd,
} from "@repo/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

export function PricingPage() {
  const { t, i18n } = useTranslation(["common", "public"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";

  return (
    <div className="container mx-auto px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
              {t("public:pricingPage.eyebrow")}
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              {t("public:pricingPage.title")}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              {t("public:pricingPage.description")}
            </p>
          </div>
        </div>

        <Tabs defaultValue="subscription" className="w-full">
          <TabsList className="mb-6 h-12 rounded-full border border-border bg-muted/40 p-1">
            <TabsTrigger value="subscription" className="h-10 rounded-full px-5">
              <Lightning className="mr-2 h-4 w-4" weight="fill" />
              {t("public:pricingPage.tabs.subscription")}
            </TabsTrigger>
            <TabsTrigger value="credits" className="h-10 rounded-full px-5">
              <Coins className="mr-2 h-4 w-4" weight="fill" />
              {t("public:pricingPage.tabs.credits")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="subscription" className="mt-0">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-xl font-semibold tracking-tight">
                  {t("public:pricingPage.subscriptionSection.title")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("public:pricingPage.subscriptionSection.description")}
                </p>
              </div>
              <Button onClick={openSubscriptionDialog} className="gap-2 sm:self-start">
                {t("public:pricingPage.subscriptionCta")}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
              {BERRYON_SUBSCRIPTION_PLANS.map((plan) => {
                const monthlyPrice = getSubscriptionMonthlyPriceUsd(plan, "monthly");
                const listMonthlyPrice = getSubscriptionListMonthlyPriceUsd(plan, "monthly");
                const storageGb =
                  getPlanEntitlements(plan.tier).workspaceStorageLimitBytes / 1024 ** 3;

                return (
                  <Card
                    key={plan.id}
                    className={cn(
                      "flex h-full flex-col bg-card/60",
                      plan.featured &&
                        "border-primary/60 bg-[radial-gradient(circle_at_top,hsl(var(--primary)/0.08),hsl(var(--card))_46%)]",
                    )}
                  >
                    <CardHeader>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <CardTitle>{t(`common:subscription.plans.${plan.id}.name`)}</CardTitle>
                          <CardDescription className="mt-2">
                            {t(`common:subscription.plans.${plan.id}.tagline`)}
                          </CardDescription>
                        </div>
                        {plan.featured ? (
                          <span className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground">
                            {t("common:subscription.badges.bestValue")}
                          </span>
                        ) : null}
                      </div>
                    </CardHeader>
                    <CardContent className="flex-1">
                      <div className="flex items-end gap-2">
                        <span className="text-4xl font-semibold tracking-tight">
                          {formatPlanPrice(monthlyPrice, language)}
                        </span>
                        <span className="pb-1 text-sm text-muted-foreground">
                          {t("common:subscription.perMonth")}
                        </span>
                        <span className="pb-1 text-sm text-muted-foreground line-through">
                          {formatPlanPrice(listMonthlyPrice, language)}
                        </span>
                      </div>
                      <ul className="mt-6 space-y-2 text-sm">
                        <PricingBullet>
                          {t("public:pricingPage.subscriptionSection.monthlyCredits", {
                            count: formatCount(plan.monthlyCredits, language),
                          })}
                        </PricingBullet>
                        <PricingBullet>
                          {t("public:pricingPage.subscriptionSection.storage", {
                            count: formatCount(storageGb, language),
                          })}
                        </PricingBullet>
                        <PricingBullet>
                          {t("common:subscription.planFeatures.premiumModels")}
                        </PricingBullet>
                      </ul>
                    </CardContent>
                    <CardFooter>
                      <Button onClick={openSubscriptionDialog} className="w-full gap-2">
                        {t("public:pricingPage.subscriptionCta")}
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          </TabsContent>

          <TabsContent value="credits" className="mt-0">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-xl font-semibold tracking-tight">
                  {t("public:pricingPage.creditSection.title")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("public:pricingPage.creditSection.description")}
                </p>
              </div>
              <Button onClick={() => openRechargeDialog()} className="gap-2 sm:self-start">
                {t("public:pricingPage.creditSection.cta")}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {CREDIT_PACKAGES.map((pkg) => (
                <Card
                  key={pkg.id}
                  className={cn(
                    "flex h-full flex-col bg-card/60",
                    pkg.popular && "border-primary/60 bg-muted/25",
                  )}
                >
                  <CardHeader>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <CardTitle>{t(`public:pricingPage.creditPackNames.${pkg.id}`)}</CardTitle>
                        <CardDescription className="mt-2">
                          {t(`public:pricingPage.creditPackDescriptions.${pkg.id}`)}
                        </CardDescription>
                      </div>
                      {pkg.popular ? (
                        <span className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground">
                          {t("public:pricingPage.badges.mostPopular")}
                        </span>
                      ) : null}
                    </div>
                  </CardHeader>
                  <CardContent className="flex-1">
                    <div className="flex min-h-14 flex-wrap items-end gap-2">
                      <span className="text-4xl font-semibold tracking-tight">
                        {formatCheckoutPrice(pkg.price, pkg.currency, language)}
                      </span>
                      <span className="pb-1 text-sm text-muted-foreground line-through">
                        {formatCheckoutPrice(pkg.listPrice, pkg.currency, language)}
                      </span>
                    </div>
                    <span className="mt-3 inline-flex rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                      {t("public:pricingPage.badges.earlyBird", {
                        percent: BERRYON_EARLY_BIRD_DISCOUNT_PERCENT,
                      })}
                    </span>
                    <ul className="mt-6 space-y-2 text-sm">
                      <PricingBullet>
                        {t("public:pricingPage.creditsLabel", {
                          count: formatCount(pkg.credits, language),
                        })}
                      </PricingBullet>
                      {pkg.bonusPercent > 0 ? (
                        <PricingBullet>
                          {t("public:pricingPage.badges.bonus", { percent: pkg.bonusPercent })}
                        </PricingBullet>
                      ) : null}
                      <PricingBullet>
                        {t("public:pricingPage.creditPackExtras.neverExpires")}
                      </PricingBullet>
                      <PricingBullet>
                        {t("public:pricingPage.creditPackExtras.securePayment")}
                      </PricingBullet>
                    </ul>
                  </CardContent>
                  <CardFooter>
                    <Button
                      onClick={() => openRechargeDialog()}
                      className="w-full gap-2"
                      variant={pkg.popular ? "default" : "outline"}
                    >
                      {t("public:pricingPage.creditSection.cta")}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </CardFooter>
                </Card>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function PricingBullet({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-center gap-2 text-muted-foreground">
      <Check className="h-4 w-4 shrink-0 text-primary" weight="bold" />
      <span>{children}</span>
    </li>
  );
}

function formatCheckoutPrice(cents: number, currency: string, language: "zh-CN" | "en") {
  if (currency.toLowerCase() === "usd") {
    return formatPlanPrice(cents / 100, language);
  }

  return formatCurrency(cents, currency, language);
}
