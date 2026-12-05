import type Stripe from "stripe";

export function getCheckoutSessionCustomerId(session: Stripe.Checkout.Session): string | null {
  const { customer } = session;
  if (typeof customer === "string") {
    return customer;
  }

  return customer?.id ?? null;
}
