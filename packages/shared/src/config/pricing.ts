/**
 * Credit package pricing configuration
 * Hardcoded for simplicity - change here and redeploy to update pricing
 */

export const CREDIT_PACKAGES = [
  {
    id: "starter",
    name: "Starter Pack",
    description: "Low-friction first purchase for trying the platform",
    credits: 50,
    price: 499, // $4.99 in cents
    currency: "usd",
    popular: false,
  },
  {
    id: "professional",
    name: "Standard Pack",
    description: "Balanced pack for repeat usage",
    credits: 250,
    price: 1999, // $19.99 in cents
    currency: "usd",
    popular: true,
  },
  {
    id: "enterprise",
    name: "Power Pack",
    description: "High-volume pack for power users",
    credits: 900,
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
