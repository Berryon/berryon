import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Calculator, Warning } from "@phosphor-icons/react";
import { CREDIT_PACKAGES } from "@repo/shared";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

type PackageInput = {
  id: string;
  name: string;
  credits: string;
  price: string;
};

const DEFAULT_CREDITS_PER_USD = "100";
const DEFAULT_USD_TO_GBP = "0.79";

const DEFAULT_PACKAGES: PackageInput[] = CREDIT_PACKAGES.map((pkg) => ({
  id: pkg.id,
  name: pkg.name.replace(/\s+Pack$/, ""),
  credits: String(pkg.credits),
  price: (pkg.price / 100).toFixed(2),
}));

const MIN_MARGIN = 0.3;

function toNumber(s: string): number {
  const n = Number.parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

function formatPercent(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return "—";
  return `${(n * 100).toFixed(digits)}%`;
}

function formatGbp(n: number, digits = 5): string {
  if (!Number.isFinite(n)) return "—";
  return `£${n.toFixed(digits)}`;
}

function formatUsd(n: number, digits = 4): string {
  if (!Number.isFinite(n)) return "—";
  return `$${n.toFixed(digits)}`;
}

function formatCreditsPerUsd(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return n.toFixed(1);
}

export function PricingPanel() {
  const { t } = useTranslation("admin");
  const [creditsPerUsd, setCreditsPerUsd] = useState(DEFAULT_CREDITS_PER_USD);
  const [usdToGbp, setUsdToGbp] = useState(DEFAULT_USD_TO_GBP);
  const [packages, setPackages] = useState<PackageInput[]>(DEFAULT_PACKAGES);

  const costUsdPerCredit = useMemo(() => {
    const parsedCreditsPerUsd = toNumber(creditsPerUsd);
    return parsedCreditsPerUsd > 0 ? 1 / parsedCreditsPerUsd : 0;
  }, [creditsPerUsd]);

  const costGbpPerCredit = useMemo(
    () => costUsdPerCredit * toNumber(usdToGbp),
    [costUsdPerCredit, usdToGbp],
  );

  const computed = useMemo(() => {
    const parsedUsdToGbp = toNumber(usdToGbp);
    const rows = packages.map((p) => {
      const credits = toNumber(p.credits);
      const price = toNumber(p.price);
      const priceUsd = parsedUsdToGbp > 0 ? price / parsedUsdToGbp : 0;
      const perCredit = credits > 0 ? price / credits : 0;
      const creditsPerRevenueUsd = priceUsd > 0 ? credits / priceUsd : 0;
      const margin = perCredit > 0 ? (perCredit - costGbpPerCredit) / perCredit : 0;
      const profit = price - credits * costGbpPerCredit;
      return { ...p, credits, price, perCredit, creditsPerRevenueUsd, margin, profit };
    });
    const baseline = rows[0]?.perCredit ?? 0;
    return rows.map((r) => ({
      ...r,
      bonus: baseline > 0 && r.perCredit > 0 ? (baseline - r.perCredit) / baseline : 0,
    }));
  }, [packages, costGbpPerCredit, usdToGbp]);

  function updatePackage(idx: number, field: "credits" | "price", value: string) {
    setPackages((prev) => prev.map((p, i) => (i === idx ? { ...p, [field]: value } : p)));
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="h-5 w-5" />
            {t("pricing.calculator.title")}
          </CardTitle>
          <p className="text-sm text-muted-foreground">{t("pricing.calculator.description")}</p>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="credits-per-usd">{t("pricing.calculator.creditsPerUsd")}</Label>
              <Input
                id="credits-per-usd"
                type="number"
                step="1"
                min="1"
                value={creditsPerUsd}
                onChange={(e) => setCreditsPerUsd(e.target.value)}
                className="bg-background"
              />
              <p className="text-xs text-muted-foreground">
                {t("pricing.calculator.creditsPerUsdHint", {
                  credits: formatCreditsPerUsd(toNumber(creditsPerUsd)),
                  usdPerCredit: formatUsd(costUsdPerCredit, 4),
                })}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="fx">{t("pricing.calculator.usdToGbp")}</Label>
              <Input
                id="fx"
                type="number"
                step="0.001"
                min="0"
                value={usdToGbp}
                onChange={(e) => setUsdToGbp(e.target.value)}
                className="bg-background"
              />
              <p className="text-xs text-muted-foreground">
                {t("pricing.calculator.usdToGbpHint")}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t("pricing.calculator.costBasis")}
              </div>
              <div className="mt-2 text-lg font-semibold tabular-nums">
                {formatGbp(costGbpPerCredit, 5)} {t("pricing.units.perCredit")}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("pricing.calculator.costBasisHint", {
                  usdPerCredit: formatUsd(costUsdPerCredit, 4),
                  usdToGbp: toNumber(usdToGbp).toFixed(3),
                })}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-sm font-medium">{t("pricing.packages.title")}</div>
            <div className="grid gap-3 sm:grid-cols-3">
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
                        {t("pricing.packages.priceGbp")}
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
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-3">{t("pricing.table.package")}</th>
                  <th className="py-2 pr-3 text-right">{t("pricing.table.creditsPerUsd")}</th>
                  <th className="py-2 pr-3 text-right">{t("pricing.table.pricePerCredit")}</th>
                  <th className="py-2 pr-3 text-right">{t("pricing.table.profit")}</th>
                  <th className="py-2 pr-3 text-right">{t("pricing.table.margin")}</th>
                  <th className="py-2 text-right">{t("pricing.table.bonus")}</th>
                </tr>
              </thead>
              <tbody>
                {computed.map((row) => {
                  const breaks = row.margin < MIN_MARGIN;
                  const validCredits = row.credits % 100 === 0 && row.credits > 0;
                  return (
                    <tr key={row.id} className="border-b border-border/50">
                      <td className="py-2 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{row.name}</span>
                          {!validCredits && (
                            <span title={t("pricing.validation.creditsMultiple")}>
                              <Warning className="h-3.5 w-3.5 text-yellow-500" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {formatCreditsPerUsd(row.creditsPerRevenueUsd)}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {formatGbp(row.perCredit, 5)}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {formatGbp(row.profit, 2)}
                      </td>
                      <td
                        className={cn(
                          "py-2 pr-3 text-right tabular-nums font-medium",
                          breaks ? "text-destructive" : "text-[#22C55E]",
                        )}
                      >
                        {formatPercent(row.margin)}
                        {breaks && <span className="ml-1">⚠</span>}
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        {row.id === computed[0]?.id ? "—" : formatPercent(row.bonus)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="rounded-lg border border-border bg-muted/40 p-4 text-sm space-y-2">
            <div className="font-medium">{t("pricing.rules.title")}</div>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>{t("pricing.rules.margin")}</li>
              <li>{t("pricing.rules.creditsMultiple")}</li>
              <li>{t("pricing.rules.bonus")}</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
