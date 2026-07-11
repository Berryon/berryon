/**
 * Credit package pricing configuration
 * Hardcoded for simplicity - change here and redeploy to update pricing
 */

import { applyEarlyBirdDiscountCents } from "./plans";

// List-price per-credit rate (lower is better value for user):
//   Starter:  1000 credits  / $12 = $0.01200/credit (baseline)
//   Standard: 3200 credits  / $36 = $0.01125/credit (+6% value)
//   Power:   10000 credits  / $99 = $0.00990/credit (+18% value)
//
// Cost basis: 133.33 credits per supplier USD (e.g. nano-banana-2 1K $0.08 -> 12 credits).
// `bonusPercent` is the rounded list-price value gain against the Starter per-credit rate.
export const CREDIT_PACKAGES = [
  {
    id: "starter",
    name: "Starter Pack",
    description: "Low-friction first purchase for trying the platform",
    credits: 1000,
    listPrice: 1200,
    price: applyEarlyBirdDiscountCents(1200),
    currency: "usd",
    popular: false,
    bonusPercent: 0,
  },
  {
    id: "professional",
    name: "Standard Pack",
    description: "Balanced pack for repeat usage",
    credits: 3200,
    listPrice: 3600,
    price: applyEarlyBirdDiscountCents(3600),
    currency: "usd",
    popular: true,
    bonusPercent: 6,
  },
  {
    id: "enterprise",
    name: "Power Pack",
    description: "High-volume pack for power users",
    credits: 10000,
    listPrice: 9900,
    price: applyEarlyBirdDiscountCents(9900),
    currency: "usd",
    popular: false,
    bonusPercent: 18,
  },
] as const;

export type CreditPackage = (typeof CREDIT_PACKAGES)[number];

/**
 * Helper to find package by ID
 */
export function getCreditPackage(packageId: string): CreditPackage | undefined {
  return CREDIT_PACKAGES.find((pkg) => pkg.id === packageId);
}

/**
 * Helper to format price for display
 */
export function formatPrice(cents: number, currency: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(cents / 100);
}
