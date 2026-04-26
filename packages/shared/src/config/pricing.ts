/**
 * Credit package pricing configuration
 * Hardcoded for simplicity - change here and redeploy to update pricing
 */

// Credit packages. Per-credit rate (lower is better value for user):
//   Starter:  200 credits / £4.99  = £0.02495/credit (baseline, 2.55× cost markup)
//   Standard: 1000 credits / £19.99 = £0.01999/credit (+25% bonus)
//   Power:    4200 credits / £69.99 = £0.01666/credit (+50% bonus)
// Cost basis: ~£0.0098/credit (fal.ai pricing × GBP/USD). Weighted-average
// markup ≈ 2.1×, leaving ~40% net margin after Stripe fees, refunds, VAT,
// and infrastructure. `bonusPercent` is the extra credits over what £price
// would buy at the Starter baseline rate.
export const CREDIT_PACKAGES = [
  {
    id: "starter",
    name: "Starter Pack",
    description: "Low-friction first purchase for trying the platform",
    credits: 200,
    price: 499, // £4.99 in pence
    currency: "gbp",
    popular: false,
    bonusPercent: 0,
  },
  {
    id: "professional",
    name: "Standard Pack",
    description: "Balanced pack for repeat usage",
    credits: 1000,
    price: 1999, // £19.99 in pence
    currency: "gbp",
    popular: true,
    bonusPercent: 25,
  },
  {
    id: "enterprise",
    name: "Power Pack",
    description: "High-volume pack for power users",
    credits: 4200,
    price: 6999, // £69.99 in pence
    currency: "gbp",
    popular: false,
    bonusPercent: 50,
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
