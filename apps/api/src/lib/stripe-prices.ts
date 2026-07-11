/**
 * Map credit-package id to a Stripe Price ID configured in env. Returns
 * `undefined` when the matching env var is unset; callers should fall
 * back to dynamic `price_data` so dev environments still work without
 * pre-created Stripe Products.
 */
export function getStripePriceId(packageId: string): string | undefined {
  let value: string | undefined;
  switch (packageId) {
    case "starter":
      value = process.env.STRIPE_PRICE_STARTER;
      break;
    case "professional":
      value = process.env.STRIPE_PRICE_PROFESSIONAL;
      break;
    case "enterprise":
      value = process.env.STRIPE_PRICE_ENTERPRISE;
      break;
    default:
      return undefined;
  }

  return !value || value === "undefined" || value === "null" ? undefined : value;
}
