import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCount, formatCurrency } from "@/i18n/format";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";
import { openSubscriptionDialog } from "@/stores/use-subscription-store";
import { Check, Sparkle } from "@phosphor-icons/react";
import { CREDIT_PACKAGES } from "@repo/shared";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

export function PricingPage() {
  const { data: session } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const { t, i18n } = useTranslation(["common", "public"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";

  const creditCheckout = useMutation({
    mutationFn: async (packageId: string) => {
      const response = await api.api.checkout.$post({
        json: { packageId, returnPath: "/pricing" },
      });
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || t("common:errors.checkoutFailed"));
      return json.data;
    },
    onSuccess: (data) => {
      window.location.replace(data.checkoutUrl);
    },
  });

  const requireAuth = (cb: () => void) => {
    if (!session) {
      navigate(ROUTES.LOGIN, { state: { from: location } });
      return;
    }
    cb();
  };

  let checkoutButtonLabel = t("common:actions.purchase");
  if (creditCheckout.isPending) {
    checkoutButtonLabel = t("common:actions.processing");
  }

  return (
    <div className="container mx-auto px-4 py-12 sm:px-6">
      <div className="mx-auto mb-10 max-w-3xl rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center sm:p-8">
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
          {t("public:pricingPage.eyebrow")}
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">
          {t("public:pricingPage.title")}
        </h1>
        <p className="mt-3 text-sm text-muted-foreground sm:text-base">
          {t("public:pricingPage.description")}
        </p>
        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button type="button" onClick={() => openSubscriptionDialog()}>
            <Sparkle className="h-4 w-4" aria-hidden />
            {t("public:pricingPage.subscriptionCta")}
          </Button>
          <Button type="button" variant="outline" onClick={() => openSubscriptionDialog()}>
            {t("public:pricingPage.subscriptionSecondaryCta")}
          </Button>
        </div>
      </div>

      <div className="mx-auto max-w-5xl">
        <div className="mb-8 text-center">
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
            {t("public:pricingPage.modeLabel")}
          </p>
        </div>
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
                      {t("public:pricingPage.creditsLabel", {
                        count: formatCount(pkg.credits, language),
                      })}
                    </span>
                  </li>
                  {pkg.bonusPercent > 0 && (
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-primary" />
                      <span className="text-sm font-medium">
                        {t("public:pricingPage.badges.bonus", { percent: pkg.bonusPercent })}
                      </span>
                    </li>
                  )}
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
                  {checkoutButtonLabel}
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
