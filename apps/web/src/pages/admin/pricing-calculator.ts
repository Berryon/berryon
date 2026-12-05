import { GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR } from "@repo/shared";

export const SUPPORTED_CURRENCIES = [
  { code: "usd", label: "USD", symbol: "$" },
  { code: "gbp", label: "GBP", symbol: "£" },
  { code: "eur", label: "EUR", symbol: "€" },
  { code: "cny", label: "CNY", symbol: "¥" },
] as const;

export type PricingCurrency = (typeof SUPPORTED_CURRENCIES)[number]["code"];

export type ExchangeRates = Record<PricingCurrency, number>;

export type CostBasisInput = {
  creditsPerCostUnit: number;
  costCurrency: PricingCurrency;
  billingCurrency: PricingCurrency;
  exchangeRates: ExchangeRates;
};

export type CreditPackageInput = {
  id: string;
  name: string;
  credits: number;
  price: number;
};

export type SubscriptionPlanInput = {
  id: string;
  name: string;
  monthlyCredits: number;
  monthlyPrice: number;
  welcomeCredits: number;
};

export type CurrencyConversionInput = {
  amount: number;
  from: PricingCurrency;
  to: PricingCurrency;
  exchangeRates: ExchangeRates;
};

export const DEFAULT_CREDITS_PER_COST_UNIT = "133.33";
export const DEFAULT_MIN_MARGIN = 0.3;
export const DEFAULT_EXCHANGE_RATES: Record<PricingCurrency, string> = {
  usd: "1",
  gbp: "0.79",
  eur: "0.92",
  cny: "7.20",
};

export function toNumber(s: string): number {
  const n = Number.parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

export function roundNumber(n: number, digits = 10): number {
  if (!Number.isFinite(n)) return 0;
  const factor = 10 ** digits;
  return Math.round(n * factor) / factor;
}

export function isPricingCurrency(value: string): value is PricingCurrency {
  return SUPPORTED_CURRENCIES.some((currency) => currency.code === value);
}

export function getCurrencySymbol(currency: PricingCurrency): string {
  return SUPPORTED_CURRENCIES.find((item) => item.code === currency)?.symbol ?? currency;
}

export function getCurrencyLabel(currency: PricingCurrency): string {
  return SUPPORTED_CURRENCIES.find((item) => item.code === currency)?.label ?? currency;
}

export function parseExchangeRates(inputs: Record<PricingCurrency, string>): ExchangeRates {
  return {
    usd: 1,
    gbp: toNumber(inputs.gbp),
    eur: toNumber(inputs.eur),
    cny: toNumber(inputs.cny),
  };
}

export function convertCurrency({
  amount,
  from,
  to,
  exchangeRates,
}: CurrencyConversionInput): number {
  const fromRate = exchangeRates[from];
  const toRate = exchangeRates[to];
  if (!Number.isFinite(amount) || fromRate <= 0 || toRate <= 0) return 0;
  return roundNumber((amount / fromRate) * toRate);
}

export function calculateCostBasis({
  creditsPerCostUnit,
  costCurrency,
  billingCurrency,
  exchangeRates,
}: CostBasisInput) {
  const costPerCreditInCostCurrency =
    creditsPerCostUnit > 0 ? roundNumber(1 / creditsPerCostUnit) : 0;
  const costPerCreditInBillingCurrency = convertCurrency({
    amount: costPerCreditInCostCurrency,
    from: costCurrency,
    to: billingCurrency,
    exchangeRates,
  });

  return {
    costPerCreditInCostCurrency,
    costPerCreditInBillingCurrency,
  };
}

function calculateMargin(revenue: number, cost: number): number {
  return revenue > 0 ? roundNumber((revenue - cost) / revenue) : 0;
}

function isPositiveMultiple(value: number, unit: number): boolean {
  return value > 0 && value % unit === 0;
}

export function calculatePayAsYouGoRows({
  packages,
  costPerCreditInBillingCurrency,
}: {
  packages: CreditPackageInput[];
  costPerCreditInBillingCurrency: number;
}) {
  const rows = packages.map((p) => {
    const perCredit = p.credits > 0 ? roundNumber(p.price / p.credits) : 0;
    const creditsPerBillingUnit = p.price > 0 ? roundNumber(p.credits / p.price) : 0;
    const cost = roundNumber(p.credits * costPerCreditInBillingCurrency);
    const profit = roundNumber(p.price - cost);
    const margin = calculateMargin(p.price, cost);
    return {
      ...p,
      perCredit,
      creditsPerBillingUnit,
      cost,
      profit,
      margin,
      validCredits: isPositiveMultiple(p.credits, 100),
    };
  });

  const baseline = rows[0]?.perCredit ?? 0;
  return rows.map((row) => ({
    ...row,
    bonus:
      baseline > 0 && row.perCredit > 0 ? roundNumber((baseline - row.perCredit) / baseline) : 0,
  }));
}

export function calculateSubscriptionRows({
  plans,
  payAsYouGoBaselinePerCredit,
  costPerCreditInBillingCurrency,
  minMargin,
}: {
  plans: SubscriptionPlanInput[];
  payAsYouGoBaselinePerCredit: number;
  costPerCreditInBillingCurrency: number;
  minMargin: number;
}) {
  return plans.map((plan) => {
    const recurringCost = roundNumber(plan.monthlyCredits * costPerCreditInBillingCurrency);
    const firstInvoiceCredits = plan.monthlyCredits + plan.welcomeCredits;
    const firstInvoiceCost = roundNumber(firstInvoiceCredits * costPerCreditInBillingCurrency);
    const monthlyPerCredit =
      plan.monthlyCredits > 0 ? roundNumber(plan.monthlyPrice / plan.monthlyCredits) : 0;
    const recurringProfit = roundNumber(plan.monthlyPrice - recurringCost);
    const firstInvoiceProfit = roundNumber(plan.monthlyPrice - firstInvoiceCost);
    const recurringCreditsPerBillingUnit =
      plan.monthlyPrice > 0 ? roundNumber(plan.monthlyCredits / plan.monthlyPrice) : 0;
    const firstInvoiceCreditsPerBillingUnit =
      plan.monthlyPrice > 0 ? roundNumber(firstInvoiceCredits / plan.monthlyPrice) : 0;
    const marginFloorCredits =
      costPerCreditInBillingCurrency > 0
        ? roundNumber((plan.monthlyPrice * (1 - minMargin)) / costPerCreditInBillingCurrency)
        : 0;

    return {
      ...plan,
      firstInvoiceCredits,
      monthlyPerCredit,
      recurringCost,
      firstInvoiceCost,
      recurringProfit,
      firstInvoiceProfit,
      recurringMargin: calculateMargin(plan.monthlyPrice, recurringCost),
      firstInvoiceMargin: calculateMargin(plan.monthlyPrice, firstInvoiceCost),
      recurringCreditsPerBillingUnit,
      firstInvoiceCreditsPerBillingUnit,
      recurringDiscount:
        payAsYouGoBaselinePerCredit > 0 && monthlyPerCredit > 0
          ? roundNumber(
              (payAsYouGoBaselinePerCredit - monthlyPerCredit) / payAsYouGoBaselinePerCredit,
            )
          : 0,
      marginFloorCredits,
      validMonthlyCredits: isPositiveMultiple(
        plan.monthlyCredits,
        GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR,
      ),
      validWelcomeCredits:
        plan.welcomeCredits >= 0 && plan.welcomeCredits % GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR === 0,
    };
  });
}
