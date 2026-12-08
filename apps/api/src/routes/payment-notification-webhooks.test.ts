import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { orders, paymentNotifications, user } from "../db/schema";
import { createTestUser } from "../test/setup";
import {
  processPaidCheckoutSession,
  processPaidSubscriptionEntitlement,
  processPaidSubscriptionInvoice,
} from "./stripe-webhook-processing";
import { processStripeCreditWebhookEvent, processStripeSubscriptionWebhookEvent } from "./webhooks";

const EVENT_CREATED = 1_784_332_800;

function checkoutSession(
  overrides: Partial<Stripe.Checkout.Session> = {},
): Stripe.Checkout.Session {
  return {
    id: "cs_test_paid",
    object: "checkout.session",
    mode: "payment",
    payment_status: "paid",
    amount_total: 1095,
    currency: "usd",
    metadata: {
      userId: "payment-notification-user",
      packageId: "balance_topup",
      balanceMicroUsd: "10000000",
    },
    ...overrides,
  } as Stripe.Checkout.Session;
}

function currentSubscriptionPeriod() {
  return {
    current_period_start: EVENT_CREATED - 60 * 60,
    current_period_end: EVENT_CREATED + 30 * 24 * 60 * 60,
  };
}

function stripeSubscription(
  overrides: Partial<Stripe.Subscription> & {
    current_period_start?: number;
    current_period_end?: number;
  } = {},
): Stripe.Subscription {
  const period = currentSubscriptionPeriod();
  return {
    id: "sub_payment_notification",
    object: "subscription",
    customer: "cus_payment_notification",
    status: "active",
    cancel_at_period_end: false,
    current_period_start: period.current_period_start,
    current_period_end: period.current_period_end,
    metadata: {
      userId: "payment-notification-user",
      planTier: "pro",
      billingInterval: "monthly",
    },
    items: {
      object: "list",
      data: [
        {
          id: "si_payment_notification",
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

function subscriptionInvoice(overrides: Partial<Stripe.Invoice> = {}): Stripe.Invoice {
  return {
    id: "in_payment_notification",
    object: "invoice",
    status: "paid",
    amount_paid: 5_520,
    amount_due: 5_520,
    currency: "usd",
    billing_reason: "subscription_create",
    parent: {
      subscription_details: {
        subscription: "sub_payment_notification",
      },
    },
    ...overrides,
  } as Stripe.Invoice;
}

function stripeEvent(
  type: Stripe.Event.Type,
  object: Stripe.Event.Data.Object,
  options: {
    id?: string;
    livemode?: boolean;
    previousAttributes?: Record<string, unknown>;
  } = {},
): Stripe.Event {
  return {
    id: options.id ?? `evt_${type.replaceAll(".", "_")}`,
    object: "event",
    type,
    created: EVENT_CREATED,
    data: {
      object,
      previous_attributes: options.previousAttributes,
    },
    livemode: options.livemode ?? false,
    pending_webhooks: 1,
    request: null,
  } as Stripe.Event;
}

function subscriptionRetriever(subscription: Stripe.Subscription) {
  return {
    subscriptions: {
      retrieve: vi.fn(async () => subscription),
    },
  } as unknown as Pick<Stripe, "subscriptions">;
}

async function createAccount() {
  vi.stubEnv("STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY", "price_pro_monthly");
  return createTestUser({
    id: "payment-notification-user",
    email: "buyer@example.com",
    balanceMicroUsd: 0,
  });
}

describe("Stripe payment notification outbox", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("queues one TEST notification after a paid top-up checkout", async () => {
    await createAccount();
    const event = stripeEvent("checkout.session.completed", checkoutSession());

    await processStripeCreditWebhookEvent(event);
    await processStripeCreditWebhookEvent(event);

    const notifications = await db.select().from(paymentNotifications);
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      dedupeKey: "stripe:evt_checkout_session_completed:credit_purchase_succeeded",
      kind: "credit_purchase_succeeded",
      payload: {
        kind: "credit_purchase_succeeded",
        livemode: false,
        userEmail: "buyer@example.com",
        amount: 1095,
        currency: "usd",
        credits: null,
        balanceMicroUsd: 10_000_000,
        occurredAt: "2026-07-18T00:00:00.000Z",
        stripeSessionId: "cs_test_paid",
      },
    });
  });

  it("does not fulfill or notify an unpaid completed checkout", async () => {
    await createAccount();
    const event = stripeEvent(
      "checkout.session.completed",
      checkoutSession({ payment_status: "unpaid" }),
    );

    await processStripeCreditWebhookEvent(event);

    expect(await db.select().from(orders)).toHaveLength(0);
    expect(await db.select().from(paymentNotifications)).toHaveLength(0);
  });

  it("fulfills delayed payments from async payment success", async () => {
    await createAccount();
    const event = stripeEvent(
      "checkout.session.async_payment_succeeded",
      checkoutSession({ payment_status: "paid" }),
    );

    await processStripeCreditWebhookEvent(event);

    expect(await db.select().from(orders)).toHaveLength(1);
    expect(await db.select().from(paymentNotifications)).toHaveLength(1);
  });

  it.each([
    ["subscription_create", "subscription_started"],
    ["subscription_cycle", "subscription_renewed"],
  ] as const)("maps %s invoices to %s", async (billingReason, kind) => {
    await createAccount();
    const subscription = stripeSubscription();
    const invoice = subscriptionInvoice({ billing_reason: billingReason });
    const event = stripeEvent("invoice.paid", invoice, {
      id: `evt_invoice_${billingReason}`,
      livemode: true,
    });

    await processStripeSubscriptionWebhookEvent(event, subscriptionRetriever(subscription));

    const [notification] = await db.select().from(paymentNotifications);
    expect(notification).toMatchObject({
      kind,
      payload: {
        kind,
        livemode: true,
        userEmail: "buyer@example.com",
        amount: 5_520,
        currency: "usd",
        planTier: "pro",
        billingInterval: "monthly",
        credits: null,
        stripeInvoiceId: "in_payment_notification",
        stripeSubscriptionId: "sub_payment_notification",
      },
    });
  });

  it("ignores non-create and non-cycle paid invoice reasons", async () => {
    await createAccount();
    const subscription = stripeSubscription();
    const event = stripeEvent(
      "invoice.paid",
      subscriptionInvoice({ billing_reason: "subscription_update" }),
    );

    await processStripeSubscriptionWebhookEvent(event, subscriptionRetriever(subscription));

    expect(await db.select().from(paymentNotifications)).toHaveLength(0);
  });

  it("resolves payment failures that arrive before subscription state", async () => {
    await createAccount();
    const subscription = stripeSubscription({ status: "past_due" });
    const invoice = subscriptionInvoice({ status: "open" });
    const event = stripeEvent("invoice.payment_failed", invoice);

    await processStripeSubscriptionWebhookEvent(event, subscriptionRetriever(subscription));

    const [updatedUser] = await db
      .select()
      .from(user)
      .where(eq(user.id, "payment-notification-user"));
    expect(updatedUser).toMatchObject({
      stripeSubscriptionId: "sub_payment_notification",
      subscriptionStatus: "past_due",
    });
    const [notification] = await db.select().from(paymentNotifications);
    expect(notification).toMatchObject({
      kind: "subscription_payment_failed",
      payload: {
        amount: 5_520,
        stripeInvoiceId: "in_payment_notification",
        stripeSubscriptionId: "sub_payment_notification",
      },
    });
  });

  it("queues cancellation scheduling only on the false-to-true transition", async () => {
    await createAccount();
    const subscription = stripeSubscription({ cancel_at_period_end: true });
    const event = stripeEvent("customer.subscription.updated", subscription, {
      previousAttributes: { cancel_at_period_end: false },
    });

    await processStripeSubscriptionWebhookEvent(event, subscriptionRetriever(subscription));

    const [notification] = await db.select().from(paymentNotifications);
    expect(notification).toMatchObject({ kind: "subscription_cancellation_scheduled" });
  });

  it("queues a subscription-ended notification after deletion", async () => {
    await createAccount();
    const subscription = stripeSubscription({ status: "canceled" });
    const event = stripeEvent("customer.subscription.deleted", subscription);

    await processStripeSubscriptionWebhookEvent(event, subscriptionRetriever(subscription));

    const [notification] = await db.select().from(paymentNotifications);
    expect(notification).toMatchObject({ kind: "subscription_ended" });
  });

  it("does not enqueue when entitlement confirmation runs outside a webhook", async () => {
    await createAccount();

    await processPaidSubscriptionEntitlement(stripeSubscription());

    expect(await db.select().from(paymentNotifications)).toHaveLength(0);
  });

  it("rolls back credit fulfillment when outbox payload validation fails", async () => {
    const account = await createAccount();

    await expect(
      processPaidCheckoutSession(checkoutSession(), {
        stripeEventId: "",
        livemode: false,
        occurredAt: new Date(EVENT_CREATED * 1000),
      }),
    ).rejects.toThrow();

    expect(await db.select().from(orders)).toHaveLength(0);
    const [storedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(storedUser.balanceMicroUsd).toBe(0);
    expect(await db.select().from(paymentNotifications)).toHaveLength(0);
  });

  it("rolls back subscription entitlement when outbox validation fails", async () => {
    await createAccount();
    const subscription = stripeSubscription();

    await expect(
      processPaidSubscriptionInvoice(subscriptionInvoice(), subscriptionRetriever(subscription), {
        stripeEventId: "",
        livemode: false,
        occurredAt: new Date(EVENT_CREATED * 1000),
      }),
    ).rejects.toThrow();

    const [storedUser] = await db
      .select()
      .from(user)
      .where(eq(user.id, "payment-notification-user"));
    expect(storedUser).toMatchObject({
      planTier: "free",
      subscriptionStatus: "inactive",
      subscriptionBalance: 0,
    });
    expect(await db.select().from(paymentNotifications)).toHaveLength(0);
  });
});
