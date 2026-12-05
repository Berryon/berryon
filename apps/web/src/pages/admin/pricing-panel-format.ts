import type { PricingCurrency } from "./pricing-calculator";

export function formatPercent(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return "—";
  return `${(n * 100).toFixed(digits)}%`;
}

export function formatCurrency(
  n: number,
  currency: PricingCurrency,
  locale: string,
  digits = 2,
): string {
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(n);
}

export function formatNumber(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return "—";
  return n.toFixed(digits);
}

export function editableMoney(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : "0.00";
}
