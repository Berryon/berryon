import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { creditRecords, orders, stripeWebhookEvents, user } from "../db/schema";
import { createTestUser } from "../test/setup";
import { reserveStripeWebhookEvent } from "./stripe-webhook-events";
import {
  checkoutSession,
  paidSubscriptionInvoice,
  stripeEvent,
  stripeSubscription,
  subscriptionRetriever,
} from "./stripe-webhook-test-fixtures";
import webhooksRoute, {
  processStripeCreditWebhookEvent,
  processStripeSubscriptionWebhookEvent,
} from "./webhooks";

const mocks = vi.hoisted(() => ({ constructEvent: vi.fn() }));
vi.mock("../lib/stripe", () => ({
  getStripe: () => ({ webhooks: { constructEvent: mocks.constructEvent } }),
}));
afterEach(() => vi.unstubAllEnvs());

describe("Stripe event recovery", () => {
  it("immediately retries a failed payment and grants credits exactly once", async () => {
    const event = stripeEvent("checkout.session.completed", checkoutSession());
    await expect(processStripeCreditWebhookEvent(event)).rejects.toThrow();
    expect((await db.select().from(stripeWebhookEvents))[0].processingStatus).toBe("failed");
    await createTestUser({ id: "test-user-id", credits: 0, permanentBalance: 0 });
    expect((await processStripeCreditWebhookEvent(event)).status).toBe("processed");
    expect((await processStripeCreditWebhookEvent(event)).status).toBe("already_processed");
    expect((await db.select().from(user))[0].credits).toBe(1000);
    expect(await db.select().from(creditRecords)).toHaveLength(1);
  });

  it("does not replace the stable billing customer when an older recharge completes", async () => {
    await createTestUser({ id: "test-user-id", credits: 0, permanentBalance: 0 });
    await db
      .update(user)
      .set({ stripeCustomerId: "cus_stable_subscription" })
      .where(eq(user.id, "test-user-id"));
    await processStripeCreditWebhookEvent(
      stripeEvent("checkout.session.completed", checkoutSession({ customer: "cus_old_recharge" })),
    );
    expect((await db.select().from(user))[0]).toMatchObject({
      stripeCustomerId: "cus_stable_subscription",
      credits: 1000,
    });
  });

  it("grants a pending recharge once across distinct concurrent Stripe events", async () => {
    await createTestUser({ id: "test-user-id", credits: 0, permanentBalance: 0 });
    await db
      .update(user)
      .set({ stripeCustomerId: "cus_stable" })
      .where(eq(user.id, "test-user-id"));
    await db.insert(orders).values({
      userId: "test-user-id",
      packageId: "starter",
      amount: 900,
      currency: "usd",
      credits: 1000,
      status: "pending",
      stripeSessionId: "cs_test_paid",
    });
    await Promise.all([
      processStripeCreditWebhookEvent(
        stripeEvent("checkout.session.completed", checkoutSession({ customer: "cus_old" })),
      ),
      processStripeCreditWebhookEvent(
        stripeEvent(
          "checkout.session.async_payment_succeeded",
          checkoutSession({ customer: "cus_old" }),
        ),
      ),
    ]);
    expect((await db.select().from(user))[0].credits).toBe(1000);
    expect(await db.select().from(creditRecords)).toHaveLength(1);
  });

  it("allows only one concurrent claimant of a failed event", async () => {
    const event = stripeEvent("invoice.paid", paidSubscriptionInvoice());
    await db
      .insert(stripeWebhookEvents)
      .values({ stripeEventId: event.id, type: event.type, processingStatus: "failed" });
    const claims = await Promise.all([
      reserveStripeWebhookEvent(event),
      reserveStripeWebhookEvent(event),
    ]);
    expect(claims.sort()).toEqual(["already_processing", "reserved"]);
  });

  it("returns a retryable HTTP response while another handler is still processing", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_synthetic");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_synthetic");
    const event = stripeEvent("checkout.session.completed", checkoutSession());
    await reserveStripeWebhookEvent(event);
    mocks.constructEvent.mockReturnValue(event);
    const app = new Hono().route("/webhooks", webhooksRoute);
    const response = await app.request("/webhooks/stripe", {
      method: "POST",
      headers: { "stripe-signature": "synthetic" },
      body: "{}",
    });
    expect(response.status).toBe(503);
  });

  it("preserves paid credits when an older failed invoice arrives after payment", async () => {
    await createTestUser({
      id: "test-user-id",
      permanentBalance: 0,
      stripeSubscriptionId: "sub_test_subscription",
    });
    const stripe = subscriptionRetriever(stripeSubscription());
    await processStripeSubscriptionWebhookEvent(
      stripeEvent("invoice.paid", paidSubscriptionInvoice()),
      stripe,
    );
    await processStripeSubscriptionWebhookEvent(
      stripeEvent("invoice.payment_failed", paidSubscriptionInvoice({ status: "open" })),
      stripe,
    );
    const [account] = await db.select().from(user).where(eq(user.id, "test-user-id"));
    expect(account).toMatchObject({ subscriptionStatus: "active", subscriptionBalance: 10000 });
    expect(
      (await db.select().from(creditRecords)).filter(
        (record) => record.type === "subscription_expire",
      ),
    ).toHaveLength(0);
  });

  it("ignores an old subscription deletion after a new subscription becomes active", async () => {
    await createTestUser({
      id: "test-user-id",
      planTier: "pro",
      subscriptionStatus: "active",
      stripeSubscriptionId: "sub_new",
      subscriptionBalance: 500,
      permanentBalance: 100,
    });
    const oldSubscription = stripeSubscription({ id: "sub_old", status: "canceled" });
    await processStripeSubscriptionWebhookEvent(
      stripeEvent("customer.subscription.deleted", oldSubscription),
      subscriptionRetriever(oldSubscription),
    );
    expect((await db.select().from(user))[0]).toMatchObject({
      stripeSubscriptionId: "sub_new",
      subscriptionStatus: "active",
      subscriptionBalance: 500,
      credits: 600,
    });
  });

  it("uses live status instead of a stale subscription update payload", async () => {
    await createTestUser({
      id: "test-user-id",
      planTier: "pro",
      subscriptionStatus: "active",
      stripeSubscriptionId: "sub_test_subscription",
      subscriptionBalance: 500,
      permanentBalance: 100,
    });
    const live = stripeSubscription();
    await db
      .update(user)
      .set({ subscriptionCurrentPeriodStart: new Date(Date.now() - 3600000) })
      .where(eq(user.id, "test-user-id"));
    await processStripeSubscriptionWebhookEvent(
      stripeEvent("customer.subscription.updated", stripeSubscription({ status: "past_due" })),
      subscriptionRetriever(live),
    );
    expect((await db.select().from(user))[0]).toMatchObject({
      subscriptionStatus: "active",
      subscriptionBalance: 500,
    });
  });
});
