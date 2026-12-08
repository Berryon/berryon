import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { balanceLedger, orders, stripeWebhookEvents, user } from "../db/schema";
import { createTestUser } from "../test/setup";
import {
  checkoutSession,
  legacyCreditPackCheckoutSession,
  paidSubscriptionInvoice,
  stripeEvent,
  stripeSubscription,
  subscriptionCheckoutSession,
  subscriptionRetriever,
} from "./stripe-webhook-test-fixtures";
import {
  processPaidCheckoutSession,
  processStripeCreditWebhookEvent,
  processStripeSubscription,
  processStripeSubscriptionWebhookEvent,
  processStripeWebhookEvent,
  processSubscriptionCheckoutSession,
  processSubscriptionPaymentProblem,
} from "./webhooks";

describe("Stripe webhook processing", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("creates a completed top-up order and adds exactly the amount once", async () => {
    const account = await createTestUser({
      id: "test-user-id",
      balanceMicroUsd: 250_000,
    });

    await processPaidCheckoutSession(checkoutSession({ customer: "cus_test_paid" }));
    await processPaidCheckoutSession(checkoutSession({ customer: "cus_test_paid" }));

    const storedOrders = await db.select().from(orders).where(eq(orders.userId, account.id));
    expect(storedOrders).toHaveLength(1);
    expect(storedOrders[0]).toMatchObject({
      packageId: "balance_topup",
      amount: 1095,
      currency: "usd",
      credits: 0,
      balanceMicroUsdGranted: 10_000_000,
      status: "completed",
      stripeSessionId: "cs_test_paid",
    });

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser.balanceMicroUsd).toBe(10_250_000);
    expect(updatedUser.credits).toBe(0);
    expect(updatedUser.stripeCustomerId).toBe("cus_test_paid");
    expect(updatedUser.hasPurchased).toBe(true);

    const records = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, account.id));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      type: "purchase",
      amountMicroUsd: 10_000_000,
      balanceBeforeMicroUsd: 250_000,
      balanceAfterMicroUsd: 10_250_000,
    });
  });

  it("completes a pending top-up order and adds the balance once", async () => {
    const account = await createTestUser({
      id: "test-user-id",
      balanceMicroUsd: 100_000,
    });

    await db.insert(orders).values({
      userId: account.id,
      packageId: "balance_topup",
      amount: 1095,
      currency: "usd",
      balanceMicroUsdGranted: 10_000_000,
      status: "pending",
      stripeSessionId: "cs_test_paid",
    });

    await processPaidCheckoutSession(checkoutSession());
    await processPaidCheckoutSession(checkoutSession());

    const [storedOrder] = await db.select().from(orders).where(eq(orders.userId, account.id));
    expect(storedOrder.status).toBe("completed");

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser.balanceMicroUsd).toBe(10_100_000);

    const records = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, account.id));
    expect(records).toHaveLength(1);
  });

  it("converts a legacy credit-pack checkout paid after the switch at $0.01 per credit", async () => {
    const account = await createTestUser({ id: "test-user-id", balanceMicroUsd: 0 });

    await processPaidCheckoutSession(legacyCreditPackCheckoutSession());

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser.balanceMicroUsd).toBe(10_000_000);
    const [order] = await db.select().from(orders).where(eq(orders.userId, account.id));
    expect(order).toMatchObject({ packageId: "starter", balanceMicroUsdGranted: 10_000_000 });
    const [record] = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, account.id));
    expect(record).toMatchObject({
      type: "purchase",
      amountMicroUsd: 10_000_000,
      metadata: { legacyCredits: 1000 },
    });
  });

  it("skips a paid session without a usable balance amount", async () => {
    await createTestUser({ id: "test-user-id", balanceMicroUsd: 0 });
    for (const metadata of [
      { userId: "test-user-id", packageId: "balance_topup" } as Stripe.Metadata,
      { userId: "test-user-id", packageId: "balance_topup", balanceMicroUsd: "-5" },
      { userId: "test-user-id", packageId: "balance_topup", balanceMicroUsd: "1.5" },
    ]) {
      await expect(
        processPaidCheckoutSession(checkoutSession({ metadata })),
      ).resolves.toMatchObject({ status: "skipped", reason: "missing_metadata" });
    }
    expect(await db.select().from(balanceLedger)).toHaveLength(0);
  });

  it("records subscription checkout without activating the plan", async () => {
    const account = await createTestUser({
      id: "test-user-id",
      balanceMicroUsd: 0,
    });

    await processSubscriptionCheckoutSession(subscriptionCheckoutSession());

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser).toMatchObject({
      stripeCustomerId: "cus_test_subscription",
      stripeSubscriptionId: "sub_test_subscription",
      planTier: "pro",
      subscriptionStatus: "inactive",
      subscriptionBillingInterval: "monthly",
      balanceMicroUsd: 0,
    });

    const records = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, account.id));
    expect(records).toHaveLength(0);
  });

  it("keeps top-up webhook idempotency separate from subscription checkout events", async () => {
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

  it("keeps subscription webhook idempotency separate from top-up checkout events", async () => {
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

  it("keeps the balance when an annual subscription is canceled at period end", async () => {
    const periodStart = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const periodEnd = new Date(Date.now() + 300 * 24 * 60 * 60 * 1000);
    const account = await createTestUser({
      balanceMicroUsd: 6_000_000,
      id: "test-user-id",
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionBillingInterval: "annual",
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
    expect(updatedUser.balanceMicroUsd).toBe(6_000_000);

    const records = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, account.id));
    expect(records).toHaveLength(0);
  });

  it("downgrades a terminated subscription without touching the balance", async () => {
    vi.stubEnv("STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY", "price_pro_monthly");
    const account = await createTestUser({
      balanceMicroUsd: 6_000_000,
      id: "test-user-id",
      planTier: "pro",
      subscriptionStatus: "active",
      stripeSubscriptionId: "sub_test_subscription",
    });

    await processStripeSubscription(stripeSubscription({ status: "canceled" }));

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser.planTier).toBe("pro");
    expect(updatedUser.subscriptionStatus).toBe("canceled");
    expect(updatedUser.balanceMicroUsd).toBe(6_000_000);
    expect(updatedUser.subscriptionCurrentPeriodStart).toBeInstanceOf(Date);
    expect(updatedUser.subscriptionCurrentPeriodEnd).toBeInstanceOf(Date);

    const records = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, account.id));
    expect(records).toHaveLength(0);
  });

  it("updates subscription status on a paid invoice without granting a monthly allowance", async () => {
    vi.stubEnv("STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY", "price_pro_monthly");
    const account = await createTestUser({
      id: "test-user-id",
      balanceMicroUsd: 0,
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
      balanceMicroUsd: 0,
      credits: 0,
    });
    expect(updatedUser.subscriptionCurrentPeriodStart).toBeInstanceOf(Date);
    expect(updatedUser.subscriptionCurrentPeriodEnd).toBeInstanceOf(Date);

    const records = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, account.id));
    expect(records).toHaveLength(0);

    const webhookEvents = await db.select().from(stripeWebhookEvents);
    expect(webhookEvents).toHaveLength(1);
    expect(webhookEvents[0]).toMatchObject({
      stripeEventId: "evt_invoice_paid_once",
      type: "invoice.paid",
      objectId: "in_test_subscription",
      processingStatus: "processed",
    });
    expect(stripe.subscriptions.retrieve).toHaveBeenCalledTimes(2);
  });

  it("activates a Creator subscription without granting a monthly allowance", async () => {
    vi.stubEnv("STRIPE_SUBSCRIPTION_PRICE_CREATOR_MONTHLY", "price_creator_monthly");
    const account = await createTestUser({
      id: "test-creator-invoice-user",
      balanceMicroUsd: 0,
      stripeSubscriptionId: "sub_test_creator",
    });
    const creatorSubscription = stripeSubscription({
      id: "sub_test_creator",
      metadata: {
        userId: account.id,
        planTier: "creator",
        billingInterval: "monthly",
      },
    });
    creatorSubscription.items.data[0]!.price = {
      id: "price_creator_monthly",
      object: "price",
    } as Stripe.Price;
    const stripe = subscriptionRetriever(creatorSubscription);
    const event = stripeEvent("invoice.paid", paidSubscriptionInvoice(), "evt_creator_paid_once");

    await processStripeWebhookEvent(event, stripe);
    await processStripeWebhookEvent(event, stripe);

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser).toMatchObject({
      planTier: "creator",
      subscriptionStatus: "active",
      subscriptionBillingInterval: "monthly",
      balanceMicroUsd: 0,
    });
  });

  it("marks a subscription past due after payment problems without touching the balance", async () => {
    const account = await createTestUser({
      balanceMicroUsd: 6_000_000,
      id: "test-user-id",
      planTier: "pro",
      subscriptionStatus: "active",
      stripeSubscriptionId: "sub_test_subscription",
    });

    await processSubscriptionPaymentProblem(
      paidSubscriptionInvoice({ id: "in_failed_subscription", status: "open" }),
      subscriptionRetriever(stripeSubscription({ status: "past_due" })),
    );

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser.subscriptionStatus).toBe("past_due");
    expect(updatedUser.balanceMicroUsd).toBe(6_000_000);

    const records = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, account.id));
    expect(records).toHaveLength(0);
  });
});
