/**
 * Credit package pricing configuration
 * Hardcoded for simplicity - change here and redeploy to update pricing
 */

// Credit packages. Per-credit rate (lower is better value for user):
//   Starter:  1000 credits  / $9  = $0.00900/credit (baseline)
//   Standard: 3200 credits  / $29 = $0.00906/credit
//   Power:    10400 credits / $79 = $0.00760/credit (+16% value)
//
// Cost basis: 133.33 credits per supplier USD (e.g. nano-banana-2 1K $0.08 -> 12 credits).
// `bonusPercent` is the percentage discount against the Starter per-credit rate.
export const CREDIT_PACKAGES = [
  {
    id: "starter",
    name: "Starter Pack",
    description: "Low-friction first purchase for trying the platform",
    credits: 1000,
    price: 900, // $9.00 in cents
    currency: "usd",
    popular: false,
    bonusPercent: 0,
  },
  {
    id: "professional",
    name: "Standard Pack",
    description: "Balanced pack for repeat usage",
    credits: 3200,
    price: 2900, // $29.00 in cents
    currency: "usd",
    popular: true,
    bonusPercent: 0,
  },
  {
    id: "enterprise",
    name: "Power Pack",
    description: "High-volume pack for power users",
    credits: 10400,
    price: 7900, // $79.00 in cents
    currency: "usd",
    popular: false,
    bonusPercent: 16,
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
