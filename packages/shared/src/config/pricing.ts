/**
 * Credit package pricing configuration
 * Hardcoded for simplicity - change here and redeploy to update pricing
 */

// Credit packages. Per-credit rate (lower is better value for user):
//   Starter:  300 credits  / £4.99  = £0.01663/credit (baseline)
//   Standard: 1500 credits / £19.99 = £0.01333/credit (+20% bonus)
//   Power:    5000 credits / £56.99 = £0.01140/credit (+32% bonus)
//
// Cost basis: 133.33 credits per supplier USD (e.g. nano-banana-2 1K $0.08 -> 12 credits).
// At USD→GBP ≈ 0.79 → ~£0.0059/credit cost.
// Resulting model gross margin: 64% / 56% / 48% (Starter / Standard / Power).
// Floor margin (Power) is ≥ 30% per pricing rule.
// `bonusPercent` is the extra credits over what £price would buy at the
// Starter baseline rate.
export const CREDIT_PACKAGES = [
  {
    id: "starter",
    name: "Starter Pack",
    description: "Low-friction first purchase for trying the platform",
    credits: 300,
    price: 499, // £4.99 in pence
    currency: "gbp",
    popular: false,
    bonusPercent: 0,
  },
  {
    id: "professional",
    name: "Standard Pack",
    description: "Balanced pack for repeat usage",
    credits: 1500,
    price: 1999, // £19.99 in pence
    currency: "gbp",
    popular: true,
    bonusPercent: 20,
  },
  {
    id: "enterprise",
    name: "Power Pack",
    description: "High-volume pack for power users",
    credits: 5000,
    price: 5699, // £56.99 in pence
    currency: "gbp",
    popular: false,
    bonusPercent: 32,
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
