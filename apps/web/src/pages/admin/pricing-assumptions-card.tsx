import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calculator, CurrencyDollar } from "@phosphor-icons/react";
import type { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import { type PricingCurrency, SUPPORTED_CURRENCIES, getCurrencyLabel } from "./pricing-calculator";
import { formatCurrency, formatNumber } from "./pricing-panel-format";

type CostBasis = {
  costPerCreditInCostCurrency: number;
  costPerCreditInBillingCurrency: number;
};

type PricingAssumptionsCardProps = {
  billingCurrency: PricingCurrency;
  costBasis: CostBasis;
  costCurrency: PricingCurrency;
  creditsPerCostUnit: string;
  exchangeRateInputs: Record<PricingCurrency, string>;
  locale: string;
  onBillingCurrencyChange: (value: string) => void;
  onCostCurrencyChange: (value: PricingCurrency) => void;
  setCreditsPerCostUnit: (value: string) => void;
  setExchangeRateInputs: Dispatch<SetStateAction<Record<PricingCurrency, string>>>;
};

export function PricingAssumptionsCard({
  billingCurrency,
  costBasis,
  costCurrency,
  creditsPerCostUnit,
  exchangeRateInputs,
  locale,
  onBillingCurrencyChange,
  onCostCurrencyChange,
  setCreditsPerCostUnit,
  setExchangeRateInputs,
}: PricingAssumptionsCardProps) {
  const { t } = useTranslation("admin");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calculator className="h-5 w-5" />
          {t("pricing.calculator.title")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">{t("pricing.calculator.description")}</p>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="space-y-2">
            <Label htmlFor="billing-currency">{t("pricing.calculator.billingCurrency")}</Label>
            <Select value={billingCurrency} onValueChange={onBillingCurrencyChange}>
              <SelectTrigger id="billing-currency" className="bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_CURRENCIES.map((currency) => (
                  <SelectItem key={currency.code} value={currency.code}>
                    {currency.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {t("pricing.calculator.billingCurrencyHint")}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="cost-currency">{t("pricing.calculator.costCurrency")}</Label>
            <Select
              value={costCurrency}
              onValueChange={(value) => onCostCurrencyChange(value as PricingCurrency)}
            >
              <SelectTrigger id="cost-currency" className="bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_CURRENCIES.map((currency) => (
                  <SelectItem key={currency.code} value={currency.code}>
                    {currency.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {t("pricing.calculator.costCurrencyHint")}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="credits-per-cost-unit">
              {t("pricing.calculator.creditsPerCostUnit", {
                currency: getCurrencyLabel(costCurrency),
              })}
            </Label>
            <Input
              id="credits-per-cost-unit"
              type="number"
              step="1"
              min="1"
              value={creditsPerCostUnit}
              onChange={(e) => setCreditsPerCostUnit(e.target.value)}
              className="bg-background"
            />
            <p className="text-xs text-muted-foreground">
              {t("pricing.calculator.creditsPerCostUnitHint", {
                credits: formatNumber(Number.parseFloat(creditsPerCostUnit), 1),
                cost: formatCurrency(
                  costBasis.costPerCreditInCostCurrency,
                  costCurrency,
                  locale,
                  5,
                ),
              })}
            </p>
          </div>

          <div className="rounded-lg border border-border bg-muted/40 p-3">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t("pricing.calculator.costBasis")}
            </div>
            <div className="mt-2 text-lg font-semibold tabular-nums">
              {formatCurrency(costBasis.costPerCreditInBillingCurrency, billingCurrency, locale, 5)}{" "}
              {t("pricing.units.perCredit")}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("pricing.calculator.costBasisHint", {
                costCurrency: getCurrencyLabel(costCurrency),
                billingCurrency: getCurrencyLabel(billingCurrency),
              })}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium">
            <CurrencyDollar className="h-4 w-4" />
            {t("pricing.fx.title")}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {SUPPORTED_CURRENCIES.filter((currency) => currency.code !== "usd").map((currency) => (
              <div key={currency.code} className="space-y-1">
                <Label htmlFor={`fx-${currency.code}`} className="text-xs">
                  {t("pricing.fx.rate", { currency: currency.label })}
                </Label>
                <Input
                  id={`fx-${currency.code}`}
                  type="number"
                  step={currency.code === "cny" ? "0.01" : "0.001"}
                  min="0"
                  value={exchangeRateInputs[currency.code]}
                  onChange={(e) =>
                    setExchangeRateInputs((prev) => ({
                      ...prev,
                      [currency.code]: e.target.value,
                    }))
                  }
                  className="bg-background"
                />
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t("pricing.fx.description")}</p>
        </div>
      </CardContent>
    </Card>
  );
}
