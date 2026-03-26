/**
 * Credit package pricing configuration
 * Hardcoded for simplicity - change here and redeploy to update pricing
 */

// Credit packages. Rate tiers (lower is better value for user):
//   Starter:  240 credits / $4.99  = $0.02079/credit (baseline)
//   Standard: 1200 credits / $19.99 = $0.01666/credit (20% off)
//   Power:    4000 credits / $59.99 = $0.01500/credit (28% off)
export const CREDIT_PACKAGES = [
  {
    id: "starter",
    name: "Starter Pack",
    description: "Low-friction first purchase for trying the platform",
    credits: 240,
    price: 499, // $4.99 in cents
    currency: "usd",
    popular: false,
  },
  {
    id: "professional",
    name: "Standard Pack",
    description: "Balanced pack for repeat usage",
    credits: 1200,
    price: 1999, // $19.99 in cents
    currency: "usd",
    popular: true,
  },
  {
    id: "enterprise",
    name: "Power Pack",
    description: "High-volume pack for power users",
    credits: 4000,
    price: 5999, // $59.99 in cents
    currency: "usd",
    popular: false,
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
