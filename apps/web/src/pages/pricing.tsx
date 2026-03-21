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
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { Check } from "@phosphor-icons/react";
import { CREDIT_PACKAGES, SUBSCRIPTION_PLANS, type SubscriptionTier } from "@repo/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

export function PricingPage() {
  const { data: session } = useSession();
  const navigate = useNavigate();
  const [billingInterval, setBillingInterval] = useState<"month" | "year">("month");
  const { t, i18n } = useTranslation(["common", "public"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";

  const creditCheckout = useMutation({
    mutationFn: async (packageId: string) => {
      const response = await api.api.checkout.$post({ json: { packageId } });
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || t("common:errors.checkoutFailed"));
      return json.data;
    },
    onSuccess: (data) => {
      window.location.href = data.checkoutUrl;
    },
  });

  const subscriptionCheckout = useMutation({
    mutationFn: async (tier: SubscriptionTier) => {
      const response = await api.api.checkout.subscription.$post({
        json: { tier: tier as "pro" | "max", interval: billingInterval },
      });
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || t("common:errors.checkoutFailed"));
      return json.data;
    },
    onSuccess: (data) => {
      window.location.href = data.checkoutUrl;
    },
  });

  const requireAuth = (cb: () => void) => {
    if (!session) {
      navigate("/login");
      return;
    }
    cb();
  };

  return (
    <div className="container mx-auto px-4 py-12 sm:px-6">
      <div className="mx-auto mb-10 max-w-3xl rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center sm:p-8">
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
          Plans & Credits
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">
          {t("public:pricingPage.title")}
        </h1>
        <p className="mt-3 text-sm text-muted-foreground sm:text-base">
          {t("public:pricingPage.description")}
        </p>
      </div>

      <Tabs defaultValue="subscriptions" className="mx-auto max-w-5xl">
        <TabsList className="mx-auto mb-8 grid h-auto w-full max-w-md grid-cols-2 rounded-xl border border-white/10 bg-white/[0.03] p-1.5">
          <TabsTrigger value="subscriptions">
            {t("public:pricingPage.tabs.subscriptions")}
          </TabsTrigger>
          <TabsTrigger value="credits">{t("public:pricingPage.tabs.credits")}</TabsTrigger>
        </TabsList>

        {/* Subscription Plans */}
        <TabsContent value="subscriptions">
          <div className="mb-6 flex justify-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] p-1">
              <button
                type="button"
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  billingInterval === "month" ? "bg-white/10" : "text-muted-foreground"
                }`}
                onClick={() => setBillingInterval("month")}
              >
                {t("public:pricingPage.intervals.monthly")}
              </button>
              <button
                type="button"
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  billingInterval === "year" ? "bg-white/10" : "text-muted-foreground"
                }`}
                onClick={() => setBillingInterval("year")}
              >
                {t("public:pricingPage.intervals.yearly")}
                <span className="ml-1.5 text-xs text-[#22C55E]">
                  {t("public:pricingPage.intervals.save")}
                </span>
              </button>
            </div>
          </div>

          <div className="grid gap-8 md:grid-cols-3">
            {SUBSCRIPTION_PLANS.map((plan) => {
              const isPro = plan.id === "pro";
              const isFree = plan.id === "free";
              const price =
                billingInterval === "year" ? Math.round(plan.yearlyPrice / 12) : plan.monthlyPrice;

              return (
                <Card
                  key={plan.id}
                  className={
                    isPro
                      ? "relative border-primary bg-white/[0.03]"
                      : "relative border-white/10 bg-white/[0.02]"
                  }
                >
                  {isPro && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <span className="rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">
                        {t("public:pricingPage.badges.recommended")}
                      </span>
                    </div>
                  )}
                  <CardHeader>
                    <CardTitle className="text-2xl">
                      {t(`public:pricingPage.planNames.${plan.id}`)}
                    </CardTitle>
                    <CardDescription>
                      {t(`public:pricingPage.planDescriptions.${plan.id}`)}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="mb-6">
                      {isFree ? (
                        <span className="text-4xl font-bold">
                          {t("public:pricingPage.planNames.free")}
                        </span>
                      ) : (
                        <>
                          <span className="text-4xl font-bold">
                            {formatCurrency(price, plan.currency, language)}
                          </span>
                          <span className="text-muted-foreground">
                            {t("public:pricingPage.intervals.perMonth")}
                          </span>
                        </>
                      )}
                    </div>
                    <ul className="space-y-2">
                      {(
                        t(`public:pricingPage.planFeatures.${plan.id}`, {
                          returnObjects: true,
                        }) as string[]
                      ).map((feature) => (
                        <li key={feature} className="flex items-center gap-2">
                          <Check className="h-4 w-4 text-primary flex-shrink-0" />
                          <span className="text-sm">{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                  <CardFooter>
                    {isFree ? (
                      <Button className="w-full" variant="outline" disabled>
                        {t("common:actions.currentPlan")}
                      </Button>
                    ) : (
                      <Button
                        className="w-full"
                        variant={isPro ? "default" : "outline"}
                        disabled={subscriptionCheckout.isPending}
                        onClick={() => requireAuth(() => subscriptionCheckout.mutate(plan.id))}
                      >
                        {subscriptionCheckout.isPending
                          ? t("common:actions.processing")
                          : t("common:actions.subscribe")}
                      </Button>
                    )}
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* Credit Packs */}
        <TabsContent value="credits">
          <div className="grid gap-8 md:grid-cols-3">
            {CREDIT_PACKAGES.map((pkg) => (
              <Card
                key={pkg.id}
                className={
                  pkg.popular
                    ? "relative border-primary bg-white/[0.03]"
                    : "relative border-white/10 bg-white/[0.02]"
                }
              >
                {pkg.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">
                      {t("public:pricingPage.badges.mostPopular")}
                    </span>
                  </div>
                )}
                <CardHeader>
                  <CardTitle className="text-2xl">
                    {t(`public:pricingPage.creditPackNames.${pkg.id}`)}
                  </CardTitle>
                  <CardDescription>
                    {t(`public:pricingPage.creditPackDescriptions.${pkg.id}`)}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="mb-6">
                    <span className="text-4xl font-bold">
                      {formatCurrency(pkg.price, pkg.currency, language)}
                    </span>
                  </div>
                  <ul className="space-y-2">
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-primary" />
                      <span className="text-sm">
                        {t("public:landingPricing.creditsLabel", {
                          count: formatCount(pkg.credits, language),
                        })}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-primary" />
                      <span className="text-sm">
                        {t("public:pricingPage.creditPackExtras.neverExpires")}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-primary" />
                      <span className="text-sm">
                        {t("public:pricingPage.creditPackExtras.securePayment")}
                      </span>
                    </li>
                  </ul>
                </CardContent>
                <CardFooter>
                  <Button
                    className="w-full"
                    variant={pkg.popular ? "default" : "outline"}
                    disabled={creditCheckout.isPending}
                    onClick={() => requireAuth(() => creditCheckout.mutate(pkg.id))}
                  >
                    {creditCheckout.isPending
                      ? t("common:actions.processing")
                      : t("common:actions.purchase")}
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
