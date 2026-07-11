import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { creditRecords, orders, stripeWebhookEvents, user } from "../db/schema";
import { createTestUser } from "../test/setup";
import {
  processPaidCheckoutSession,
  processStripeCreditWebhookEvent,
  processStripeSubscription,
  processStripeSubscriptionWebhookEvent,
  processStripeWebhookEvent,
  processSubscriptionCheckoutSession,
  processSubscriptionPaymentProblem,
} from "./webhooks";

function checkoutSession(
  overrides: Partial<Stripe.Checkout.Session> = {},
): Stripe.Checkout.Session {
  return {
    id: "cs_test_paid",
    object: "checkout.session",
    mode: "payment",
    amount_total: 900,
    currency: "usd",
    metadata: {
      userId: "test-user-id",
      packageId: "starter",
      credits: "1000",
    },
    ...overrides,
  } as Stripe.Checkout.Session;
}

function subscriptionCheckoutSession(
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

function stripeSubscription(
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

function paidSubscriptionInvoice(overrides: Partial<Stripe.Invoice> = {}): Stripe.Invoice {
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

function stripeEvent(
  type: Stripe.Event.Type,
  object: Stripe.Event.Data.Object,
  id = `evt_${type.replaceAll(".", "_")}`,
): Stripe.Event {
  return {
    id,
    object: "event",
    type,
    data: { object },
    livemode: false,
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

describe("Stripe webhook processing", () => {
  const originalProMonthlyPrice = process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY;
  const originalCreatorMonthlyPrice = process.env.STRIPE_SUBSCRIPTION_PRICE_CREATOR_MONTHLY;

  afterEach(() => {
    if (originalProMonthlyPrice === undefined) {
      process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = undefined;
    } else {
      process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = originalProMonthlyPrice;
    }
    if (originalCreatorMonthlyPrice === undefined) {
      process.env.STRIPE_SUBSCRIPTION_PRICE_CREATOR_MONTHLY = undefined;
    } else {
      process.env.STRIPE_SUBSCRIPTION_PRICE_CREATOR_MONTHLY = originalCreatorMonthlyPrice;
    }
    vi.restoreAllMocks();
  });

  it("creates a completed order and credits the user idempotently", async () => {
    const account = await createTestUser({
      id: "test-user-id",
      credits: 25,
      dailyBalance: 0,
      permanentBalance: 25,
    });

    await processPaidCheckoutSession(checkoutSession({ customer: "cus_test_paid" }));
    await processPaidCheckoutSession(checkoutSession({ customer: "cus_test_paid" }));

    const storedOrders = await db.select().from(orders).where(eq(orders.userId, account.id));
    expect(storedOrders).toHaveLength(1);
    expect(storedOrders[0]).toMatchObject({
      packageId: "starter",
      amount: 900,
      currency: "usd",
      credits: 1000,
      status: "completed",
      stripeSessionId: "cs_test_paid",
    });

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser.credits).toBe(1025);
    expect(updatedUser.permanentBalance).toBe(1025);
    expect(updatedUser.stripeCustomerId).toBe("cus_test_paid");

    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      type: "purchase",
      amount: 1000,
      balanceBefore: 25,
      balanceAfter: 1025,
    });
  });

  it("completes a pending checkout order and credits the user once", async () => {
    const account = await createTestUser({
      id: "test-user-id",
      credits: 10,
      dailyBalance: 0,
      permanentBalance: 10,
    });

    await db.insert(orders).values({
      userId: account.id,
      packageId: "starter",
      amount: 900,
      currency: "usd",
      credits: 1000,
      status: "pending",
      stripeSessionId: "cs_test_paid",
    });

    await processPaidCheckoutSession(checkoutSession());
    await processPaidCheckoutSession(checkoutSession());

    const [storedOrder] = await db.select().from(orders).where(eq(orders.userId, account.id));
    expect(storedOrder.status).toBe("completed");

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser.credits).toBe(1010);

    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));
    expect(records).toHaveLength(1);
  });

  it("records subscription checkout without activating the plan", async () => {
    const account = await createTestUser({
      id: "test-user-id",
      credits: 0,
      permanentBalance: 0,
    });

    await processSubscriptionCheckoutSession(subscriptionCheckoutSession());

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser).toMatchObject({
      stripeCustomerId: "cus_test_subscription",
      stripeSubscriptionId: "sub_test_subscription",
      planTier: "pro",
      subscriptionStatus: "inactive",
      subscriptionBillingInterval: "monthly",
      subscriptionBalance: 0,
      credits: 0,
    });

    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));
    expect(records).toHaveLength(0);
  });

  it("keeps credit webhook idempotency separate from subscription checkout events", async () => {
    const result = await processStripeCreditWebhookEvent(
      stripeEvent(
        "checkout.session.completed",
        subscriptionCheckoutSession(),
        "evt_subscription_checkout_for_credit_webhook",
      ),
    );

    expect(result).toMatchObject({
      status: "ignored",
      reason: "not_payment_checkout",
      stripeEventId: "evt_subscription_checkout_for_credit_webhook",
    });

    const webhookEvents = await db.select().from(stripeWebhookEvents);
    expect(webhookEvents).toHaveLength(0);
  });

  it("keeps subscription webhook idempotency separate from credit checkout events", async () => {
    const result = await processStripeSubscriptionWebhookEvent(
      stripeEvent(
        "checkout.session.completed",
        checkoutSession(),
        "evt_credit_checkout_for_subscription_webhook",
      ),
    );

    expect(result).toMatchObject({
      status: "ignored",
      reason: "not_subscription_checkout",
      stripeEventId: "evt_credit_checkout_for_subscription_webhook",
    });

    const webhookEvents = await db.select().from(stripeWebhookEvents);
    expect(webhookEvents).toHaveLength(0);
  });

  it("keeps paid annual subscription credits when renewal is canceled at period end", async () => {
    const periodStart = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const periodEnd = new Date(Date.now() + 300 * 24 * 60 * 60 * 1000);
    const account = await createTestUser({
      id: "test-user-id",
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionBillingInterval: "annual",
      subscriptionBalance: 500,
      permanentBalance: 100,
      stripeSubscriptionId: "sub_test_subscription",
    });
    await db
      .update(user)
      .set({
        subscriptionCurrentPeriodStart: periodStart,
        subscriptionCurrentPeriodEnd: periodEnd,
      })
      .where(eq(user.id, account.id));

    await processStripeSubscription(
      stripeSubscription({
        status: "active",
        cancel_at_period_end: true,
        current_period_start: Math.floor(periodStart.getTime() / 1000),
        current_period_end: Math.floor(periodEnd.getTime() / 1000),
        metadata: {
          userId: "test-user-id",
          planTier: "pro",
          billingInterval: "annual",
        },
        items: {
          object: "list",
          data: [
            {
              id: "si_test",
              object: "subscription_item",
              current_period_start: Math.floor(periodStart.getTime() / 1000),
              current_period_end: Math.floor(periodEnd.getTime() / 1000),
              price: { id: "price_pro_annual", object: "price" } as Stripe.Price,
            },
          ],
          has_more: false,
          url: "",
        } as Stripe.ApiList<Stripe.SubscriptionItem>,
      }),
    );

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser.planTier).toBe("pro");
    expect(updatedUser.subscriptionStatus).toBe("active");
    expect(updatedUser.subscriptionBillingInterval).toBe("annual");
    expect(updatedUser.subscriptionCancelAtPeriodEnd).toBe(true);
    expect(updatedUser.subscriptionBalance).toBe(500);
    expect(updatedUser.permanentBalance).toBe(100);
    expect(updatedUser.credits).toBe(600);

    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));
    expect(records).toHaveLength(0);
  });

  it("expires subscription credits with an audit record when the subscription is terminated", async () => {
    process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = "price_pro_monthly";
    const account = await createTestUser({
      id: "test-user-id",
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionBalance: 500,
      permanentBalance: 100,
      stripeSubscriptionId: "sub_test_subscription",
    });

    await processStripeSubscription(stripeSubscription({ status: "canceled" }));

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser.planTier).toBe("pro");
    expect(updatedUser.subscriptionStatus).toBe("canceled");
    expect(updatedUser.subscriptionBalance).toBe(0);
    expect(updatedUser.permanentBalance).toBe(100);
    expect(updatedUser.credits).toBe(100);
    expect(updatedUser.subscriptionCurrentPeriodStart).toBeInstanceOf(Date);
    expect(updatedUser.subscriptionCurrentPeriodEnd).toBeInstanceOf(Date);

    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      type: "subscription_expire",
      amount: -500,
      balanceBefore: 600,
      balanceAfter: 100,
      metadata: { reason: "subscription_inactive" },
    });
  });

  it("grants subscription credits on a paid invoice once", async () => {
    process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = "price_pro_monthly";
    const account = await createTestUser({
      id: "test-user-id",
      credits: 0,
      permanentBalance: 0,
      stripeSubscriptionId: "sub_test_subscription",
    });
    const stripe = subscriptionRetriever(
      stripeSubscription({
        current_period_start: undefined,
        current_period_end: undefined,
      }),
    );
    const event = stripeEvent("invoice.paid", paidSubscriptionInvoice(), "evt_invoice_paid_once");

    await processStripeWebhookEvent(event, stripe);
    await processStripeWebhookEvent(event, stripe);

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser).toMatchObject({
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionBillingInterval: "monthly",
      subscriptionBalance: 10000,
      credits: 10000,
    });
    expect(updatedUser.subscriptionCurrentPeriodStart).toBeInstanceOf(Date);
    expect(updatedUser.subscriptionCurrentPeriodEnd).toBeInstanceOf(Date);

    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      type: "subscription_grant",
      amount: 10000,
      balanceBefore: 0,
      balanceAfter: 10000,
    });

    const webhookEvents = await db.select().from(stripeWebhookEvents);
    expect(webhookEvents).toHaveLength(1);
    expect(webhookEvents[0]).toMatchObject({
      stripeEventId: "evt_invoice_paid_once",
      type: "invoice.paid",
      objectId: "in_test_subscription",
      processingStatus: "processed",
    });
    expect(stripe.subscriptions.retrieve).toHaveBeenCalledTimes(1);
  });

  it("activates Creator and grants 6,000 subscription credits once", async () => {
    process.env.STRIPE_SUBSCRIPTION_PRICE_CREATOR_MONTHLY = "price_creator_monthly";
    const account = await createTestUser({
      id: "test-creator-invoice-user",
      credits: 0,
      permanentBalance: 0,
      stripeSubscriptionId: "sub_test_creator",
    });
    const creatorSubscription = stripeSubscription({
      id: "sub_test_creator",
      metadata: {
        userId: account.id,
        planTier: "creator",
        billingInterval: "monthly",
      },
      items: {
        object: "list",
        data: [
          {
            id: "si_test_creator",
            object: "subscription_item",
            current_period_start: Math.floor(Date.now() / 1000) - 60 * 60,
            current_period_end: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
            price: { id: "price_creator_monthly", object: "price" },
          },
        ],
        has_more: false,
        url: "",
      } as Stripe.ApiList<Stripe.SubscriptionItem>,
    });
    const stripe = subscriptionRetriever(creatorSubscription);
    const event = stripeEvent("invoice.paid", paidSubscriptionInvoice(), "evt_creator_paid_once");

    await processStripeWebhookEvent(event, stripe);
    await processStripeWebhookEvent(event, stripe);

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser).toMatchObject({
      planTier: "creator",
      subscriptionStatus: "active",
      subscriptionBillingInterval: "monthly",
      subscriptionBalance: 6000,
      credits: 6000,
    });

    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ type: "subscription_grant", amount: 6000 });
  });

  it("marks subscription past due and expires subscription credits after payment problems", async () => {
    const account = await createTestUser({
      id: "test-user-id",
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionBalance: 500,
      permanentBalance: 100,
      stripeSubscriptionId: "sub_test_subscription",
    });

    await processSubscriptionPaymentProblem(
      paidSubscriptionInvoice({ id: "in_failed_subscription", status: "open" }),
    );

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser.subscriptionStatus).toBe("past_due");
    expect(updatedUser.subscriptionBalance).toBe(0);
    expect(updatedUser.permanentBalance).toBe(100);
    expect(updatedUser.credits).toBe(100);

    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      type: "subscription_expire",
      amount: -500,
      balanceBefore: 600,
      balanceAfter: 100,
      metadata: { reason: "subscription_inactive" },
    });
  });
});
