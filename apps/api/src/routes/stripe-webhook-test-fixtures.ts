import type Stripe from "stripe";
import { vi } from "vitest";

export function checkoutSession(
  overrides: Partial<Stripe.Checkout.Session> = {},
): Stripe.Checkout.Session {
  return {
    id: "cs_test_paid",
    object: "checkout.session",
    mode: "payment",
    payment_status: "paid",
    // A $10 top-up from before top-ups became fee-free: $10 + 5.5% + $0.40
    amount_total: 1095,
    currency: "usd",
    metadata: {
      userId: "test-user-id",
      packageId: "balance_topup",
      balanceMicroUsd: "10000000",
    },
    ...overrides,
  } as Stripe.Checkout.Session;
}

/** A credit-pack session created before the USD switch and paid after it. */
export function legacyCreditPackCheckoutSession(
  overrides: Partial<Stripe.Checkout.Session> = {},
): Stripe.Checkout.Session {
  return checkoutSession({
    id: "cs_test_legacy_pack",
    amount_total: 960,
    metadata: { userId: "test-user-id", packageId: "starter", credits: "1000" },
    ...overrides,
  });
}

export function subscriptionCheckoutSession(
  overrides: Partial<Stripe.Checkout.Session> = {},
): Stripe.Checkout.Session {
  return {
    id: "cs_test_subscription",
    object: "checkout.session",
    mode: "subscription",
    customer: "cus_test_subscription",
    subscription: "sub_test_subscription",
    metadata: {
      userId: "test-user-id",
      planTier: "pro",
      billingInterval: "monthly",
    },
    ...overrides,
  } as Stripe.Checkout.Session;
}

function currentSubscriptionPeriod() {
  const nowSeconds = Math.floor(Date.now() / 1000);
  return {
    current_period_start: nowSeconds - 60 * 60,
    current_period_end: nowSeconds + 30 * 24 * 60 * 60,
  };
}

export function stripeSubscription(
  overrides: Partial<Stripe.Subscription> & {
    current_period_start?: number;
    current_period_end?: number;
  } = {},
): Stripe.Subscription {
  const period = currentSubscriptionPeriod();
  return {
    id: "sub_test_subscription",
    object: "subscription",
    customer: "cus_test_subscription",
    status: "active",
    cancel_at_period_end: false,
    current_period_start: period.current_period_start,
    current_period_end: period.current_period_end,
    metadata: {
      userId: "test-user-id",
      planTier: "pro",
      billingInterval: "monthly",
    },
    items: {
      object: "list",
      data: [
        {
          id: "si_test",
          object: "subscription_item",
          current_period_start: period.current_period_start,
          current_period_end: period.current_period_end,
          price: { id: "price_pro_monthly", object: "price" },
        },
      ],
      has_more: false,
      url: "",
    },
    ...overrides,
  } as Stripe.Subscription;
}

export function paidSubscriptionInvoice(overrides: Partial<Stripe.Invoice> = {}): Stripe.Invoice {
  return {
    id: "in_test_subscription",
    object: "invoice",
    status: "paid",
    parent: {
      subscription_details: {
        subscription: "sub_test_subscription",
      },
    },
    ...overrides,
  } as Stripe.Invoice;
}

export function stripeEvent(
  type: Stripe.Event.Type,
  object: Stripe.Event.Data.Object,
  id = `evt_${type.replaceAll(".", "_")}`,
): Stripe.Event {
  return {
    id,
    object: "event",
    type,
    created: Math.floor(Date.now() / 1000),
    data: { object },
    livemode: false,
    pending_webhooks: 1,
    request: null,
  } as Stripe.Event;
}

export function subscriptionRetriever(subscription: Stripe.Subscription) {
  return {
    subscriptions: {
      retrieve: vi.fn(async () => subscription),
    },
  } as unknown as Pick<Stripe, "subscriptions">;
}
