import { env } from "../env";

/**
 * Map credit-package id to a Stripe Price ID configured in env. Returns
 * `undefined` when the matching env var is unset; callers should fall
 * back to dynamic `price_data` so dev environments still work without
 * pre-created Stripe Products.
 */
export function getStripePriceId(packageId: string): string | undefined {
  switch (packageId) {
    case "starter":
      return env.STRIPE_PRICE_STARTER;
    case "professional":
      return env.STRIPE_PRICE_PROFESSIONAL;
    case "enterprise":
      return env.STRIPE_PRICE_ENTERPRISE;
    default:
      return undefined;
  }
}
