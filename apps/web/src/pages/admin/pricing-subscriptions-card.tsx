import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Repeat, Warning } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import {
  DEFAULT_MIN_MARGIN,
  type PricingCurrency,
  type calculateSubscriptionRows,
  getCurrencyLabel,
} from "./pricing-calculator";
import { formatCurrency, formatNumber, formatPercent } from "./pricing-panel-format";
import type { SubscriptionInput } from "./pricing-panel-types";

type SubscriptionRow = ReturnType<typeof calculateSubscriptionRows>[number];

type PricingSubscriptionsCardProps = {
  billingCurrency: PricingCurrency;
  locale: string;
  subscriptionPlans: SubscriptionInput[];
  subscriptionRows: SubscriptionRow[];
  updateSubscriptionPlan: (
    idx: number,
    field: "name" | "monthlyCredits" | "monthlyPrice" | "welcomeCredits",
    value: string,
  ) => void;
};

export function PricingSubscriptionsCard({
  billingCurrency,
  locale,
  subscriptionPlans,
  subscriptionRows,
  updateSubscriptionPlan,
}: PricingSubscriptionsCardProps) {
  const { t } = useTranslation("admin");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl">
          <Repeat className="h-5 w-5" />
          {t("pricing.subscriptions.title")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">{t("pricing.subscriptions.description")}</p>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-3 lg:grid-cols-3">
          {subscriptionPlans.map((plan, i) => (
            <div key={plan.id} className="rounded-lg border border-border bg-card p-3">
              <div className="space-y-2">
                <div className="space-y-1">
                  <Label htmlFor={`${plan.id}-name`} className="text-xs">
                    {t("pricing.subscriptions.planName")}
                  </Label>
                  <Input
                    id={`${plan.id}-name`}
                    value={plan.name}
                    onChange={(e) => updateSubscriptionPlan(i, "name", e.target.value)}
                    className="bg-background"
                  />
                </div>
                <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                  <div className="space-y-1">
                    <Label htmlFor={`${plan.id}-monthly-price`} className="text-xs">
                      {t("pricing.subscriptions.monthlyPrice", {
                        currency: getCurrencyLabel(billingCurrency),
                      })}
                    </Label>
                    <Input
                      id={`${plan.id}-monthly-price`}
                      type="number"
                      step="0.01"
                      min="0"
                      value={plan.monthlyPrice}
                      onChange={(e) => updateSubscriptionPlan(i, "monthlyPrice", e.target.value)}
                      className="bg-background"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`${plan.id}-monthly-credits`} className="text-xs">
                      {t("pricing.subscriptions.monthlyCredits")}
                    </Label>
                    <Input
                      id={`${plan.id}-monthly-credits`}
                      type="number"
                      step="8"
                      min="0"
                      value={plan.monthlyCredits}
                      onChange={(e) => updateSubscriptionPlan(i, "monthlyCredits", e.target.value)}
                      className="bg-background"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`${plan.id}-welcome-credits`} className="text-xs">
                      {t("pricing.subscriptions.welcomeCredits")}
                    </Label>
                    <Input
                      id={`${plan.id}-welcome-credits`}
                      type="number"
                      step="8"
                      min="0"
                      value={plan.welcomeCredits}
                      onChange={(e) => updateSubscriptionPlan(i, "welcomeCredits", e.target.value)}
                      className="bg-background"
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="py-2 pr-3">{t("pricing.subscriptions.plan")}</th>
                <th className="py-2 pr-3 text-right">
                  {t("pricing.subscriptions.recurringCreditsPerUnit", {
                    currency: getCurrencyLabel(billingCurrency),
                  })}
                </th>
                <th className="py-2 pr-3 text-right">
                  {t("pricing.subscriptions.firstInvoiceCreditsPerUnit", {
                    currency: getCurrencyLabel(billingCurrency),
                  })}
                </th>
                <th className="py-2 pr-3 text-right">
                  {t("pricing.subscriptions.recurringProfit")}
                </th>
                <th className="py-2 pr-3 text-right">
                  {t("pricing.subscriptions.recurringMargin")}
                </th>
                <th className="py-2 pr-3 text-right">
                  {t("pricing.subscriptions.firstInvoiceMargin")}
                </th>
                <th className="py-2 text-right">{t("pricing.subscriptions.marginFloorCredits")}</th>
              </tr>
            </thead>
            <tbody>
              {subscriptionRows.map((row) => {
                const recurringBreaks = row.recurringMargin < DEFAULT_MIN_MARGIN;
                const firstInvoiceBreaks = row.firstInvoiceMargin < DEFAULT_MIN_MARGIN;
                const invalidCredits = !row.validMonthlyCredits || !row.validWelcomeCredits;
                return (
                  <tr key={row.id} className="border-b border-border/50">
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{row.name}</span>
                        {invalidCredits && (
                          <span title={t("pricing.validation.subscriptionCreditsMultiple")}>
                            <Warning className="h-3.5 w-3.5 text-destructive" />
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t("pricing.subscriptions.monthlyPlusWelcome", {
                          monthly: formatNumber(row.monthlyCredits, 0),
                          welcome: formatNumber(row.welcomeCredits, 0),
                        })}
                      </div>
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {formatNumber(row.recurringCreditsPerBillingUnit, 1)}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {formatNumber(row.firstInvoiceCreditsPerBillingUnit, 1)}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {formatCurrency(row.recurringProfit, billingCurrency, locale, 2)}
                    </td>
                    <td
                      className={cn(
                        "py-2 pr-3 text-right tabular-nums font-medium",
                        recurringBreaks && "text-destructive",
                      )}
                    >
                      {formatPercent(row.recurringMargin)}
                      {recurringBreaks && <span className="ml-1">!</span>}
                    </td>
                    <td
                      className={cn(
                        "py-2 pr-3 text-right tabular-nums font-medium",
                        firstInvoiceBreaks && "text-destructive",
                      )}
                    >
                      {formatPercent(row.firstInvoiceMargin)}
                      {firstInvoiceBreaks && <span className="ml-1">!</span>}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {formatNumber(row.marginFloorCredits, 0)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="rounded-lg border border-border bg-muted/40 p-4 text-sm">
          <div className="font-medium">{t("pricing.rules.title")}</div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
            <li>{t("pricing.rules.margin")}</li>
            <li>{t("pricing.rules.creditsMultiple")}</li>
            <li>{t("pricing.rules.bonus")}</li>
            <li>{t("pricing.rules.subscriptionGift")}</li>
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
