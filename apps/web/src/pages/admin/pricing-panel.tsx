import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Calculator, Warning } from "@phosphor-icons/react";
import { useMemo, useState } from "react";

type PackageInput = {
  id: string;
  name: string;
  credits: string;
  price: string;
};

const DEFAULT_PACKAGES: PackageInput[] = [
  { id: "starter", name: "Starter", credits: "300", price: "4.99" },
  { id: "standard", name: "Standard", credits: "1500", price: "19.99" },
  { id: "power", name: "Power", credits: "5000", price: "49.99" },
];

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

export function PricingPanel() {
  const [costUsdPerCredit, setCostUsdPerCredit] = useState("0.01");
  const [usdToGbp, setUsdToGbp] = useState("0.79");
  const [packages, setPackages] = useState<PackageInput[]>(DEFAULT_PACKAGES);

  const costGbpPerCredit = useMemo(
    () => toNumber(costUsdPerCredit) * toNumber(usdToGbp),
    [costUsdPerCredit, usdToGbp],
  );

  const computed = useMemo(() => {
    const rows = packages.map((p) => {
      const credits = toNumber(p.credits);
      const price = toNumber(p.price);
      const perCredit = credits > 0 ? price / credits : 0;
      const margin = perCredit > 0 ? (perCredit - costGbpPerCredit) / perCredit : 0;
      const profit = price - credits * costGbpPerCredit;
      return { ...p, credits, price, perCredit, margin, profit };
    });
    const baseline = rows[0]?.perCredit ?? 0;
    return rows.map((r) => ({
      ...r,
      bonus: baseline > 0 && r.perCredit > 0 ? (baseline - r.perCredit) / baseline : 0,
    }));
  }, [packages, costGbpPerCredit]);

  function updatePackage(idx: number, field: "credits" | "price", value: string) {
    setPackages((prev) => prev.map((p, i) => (i === idx ? { ...p, [field]: value } : p)));
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="h-5 w-5" />
            定价计算器
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            调整包配置，实时查看 £/credit、毛利率和 Bonus。最低档毛利率不应低于 30%。
          </p>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="cost-usd">1 credit 成本（USD）</Label>
              <Input
                id="cost-usd"
                type="number"
                step="0.001"
                min="0"
                value={costUsdPerCredit}
                onChange={(e) => setCostUsdPerCredit(e.target.value)}
                className="bg-background"
              />
              <p className="text-xs text-muted-foreground">
                示例：nano-banana-2 1K = $0.08，扣 8 credits → $0.01/credit
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="fx">汇率（USD → GBP）</Label>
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
                = {formatGbp(costGbpPerCredit, 5)} / credit（成本端，英镑）
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-sm font-medium">充值包配置</div>
            <div className="grid gap-3 sm:grid-cols-3">
              {packages.map((p, i) => (
                <div key={p.id} className="rounded-lg border border-border bg-card p-3">
                  <div className="mb-2 text-sm font-semibold">{p.name}</div>
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <Label htmlFor={`${p.id}-credits`} className="text-xs">
                        Credits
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
                        价格（GBP）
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
                  <th className="py-2 pr-3">包</th>
                  <th className="py-2 pr-3 text-right">£/credit</th>
                  <th className="py-2 pr-3 text-right">单包利润</th>
                  <th className="py-2 pr-3 text-right">毛利率</th>
                  <th className="py-2 text-right">Bonus</th>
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
                            <span title="Credits 应该是 100 的倍数">
                              <Warning className="h-3.5 w-3.5 text-yellow-500" />
                            </span>
                          )}
                        </div>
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
            <div className="font-medium">定价规则</div>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>毛利率红线：≥ 30%（破线时标红）</li>
              <li>Credits 必须是 100 的倍数</li>
              <li>Bonus = (Starter £/credit − 当前包 £/credit) / Starter £/credit</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
