import { Warning } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  type calculatePayAsYouGoRows,
  DEFAULT_MIN_MARGIN,
  getCurrencyLabel,
  type PricingCurrency,
} from "./pricing-calculator";
import { formatCurrency, formatNumber, formatPercent } from "./pricing-panel-format";
import type { PackageInput } from "./pricing-panel-types";

type PayAsYouGoRow = ReturnType<typeof calculatePayAsYouGoRows>[number];

type PricingPackagesCardProps = {
  billingCurrency: PricingCurrency;
  locale: string;
  packages: PackageInput[];
  payAsYouGoRows: PayAsYouGoRow[];
  updatePackage: (idx: number, field: "credits" | "price", value: string) => void;
};

export function PricingPackagesCard({
  billingCurrency,
  locale,
  packages,
  payAsYouGoRows,
  updatePackage,
}: PricingPackagesCardProps) {
  const { t } = useTranslation("admin");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{t("pricing.packages.title")}</CardTitle>
        <p className="text-sm text-muted-foreground">
          {t("pricing.packages.description", {
            currency: getCurrencyLabel(billingCurrency),
          })}
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-3 md:grid-cols-3">
          {packages.map((p, i) => (
            <div key={p.id} className="rounded-lg border border-border bg-card p-3">
              <div className="mb-2 text-sm font-semibold">{p.name}</div>
              <div className="space-y-2">
                <div className="space-y-1">
                  <Label htmlFor={`${p.id}-credits`} className="text-xs">
                    {t("pricing.packages.credits")}
                  </Label>
                  <Input
                    id={`${p.id}-credits`}
                    type="number"
                    step="100"
                    min="0"
                    value={p.credits}
                    onChange={(e) => updatePackage(i, "credits", e.target.value)}
                    className="bg-background"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`${p.id}-price`} className="text-xs">
                    {t("pricing.packages.price", {
                      currency: getCurrencyLabel(billingCurrency),
                    })}
                  </Label>
                  <Input
                    id={`${p.id}-price`}
                    type="number"
                    step="0.01"
                    min="0"
                    value={p.price}
                    onChange={(e) => updatePackage(i, "price", e.target.value)}
                    className="bg-background"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="py-2 pr-3">{t("pricing.table.package")}</th>
                <th className="py-2 pr-3 text-right">
                  {t("pricing.table.creditsPerUnit", {
                    currency: getCurrencyLabel(billingCurrency),
                  })}
                </th>
                <th className="py-2 pr-3 text-right">{t("pricing.table.pricePerCredit")}</th>
                <th className="py-2 pr-3 text-right">{t("pricing.table.profit")}</th>
                <th className="py-2 pr-3 text-right">{t("pricing.table.margin")}</th>
                <th className="py-2 text-right">{t("pricing.table.bonus")}</th>
              </tr>
            </thead>
            <tbody>
              {payAsYouGoRows.map((row) => {
                const breaks = row.margin < DEFAULT_MIN_MARGIN;
                return (
                  <tr key={row.id} className="border-b border-border/50">
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{row.name}</span>
                        {!row.validCredits && (
                          <span title={t("pricing.validation.packageCreditsMultiple")}>
                            <Warning className="h-3.5 w-3.5 text-destructive" />
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {formatNumber(row.creditsPerBillingUnit, 1)}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {formatCurrency(row.perCredit, billingCurrency, locale, 5)}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {formatCurrency(row.profit, billingCurrency, locale, 2)}
                    </td>
                    <td
                      className={cn(
                        "py-2 pr-3 text-right tabular-nums font-medium",
                        breaks && "text-destructive",
                      )}
                    >
                      {formatPercent(row.margin)}
                      {breaks && <span className="ml-1">!</span>}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {row.id === payAsYouGoRows[0]?.id ? "—" : formatPercent(row.bonus)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
