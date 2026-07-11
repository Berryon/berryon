import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { user } from "../db/schema";
import { createTestUser } from "../test/setup";
import checkoutRoute from "./checkout";

const mocks = vi.hoisted(() => ({
  getSessionOrMock: vi.fn(),
  checkoutSessionsRetrieve: vi.fn(),
  subscriptionsRetrieve: vi.fn(),
}));

vi.mock("../lib/mock-session", () => ({
  getSessionOrMock: mocks.getSessionOrMock,
}));

vi.mock("../lib/stripe", () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        retrieve: mocks.checkoutSessionsRetrieve,
      },
    },
    subscriptions: {
      retrieve: mocks.subscriptionsRetrieve,
    },
  }),
}));

function currentSubscriptionPeriod() {
  const nowSeconds = Math.floor(Date.now() / 1000);
  return {
    current_period_start: nowSeconds - 60 * 60,
    current_period_end: nowSeconds + 30 * 24 * 60 * 60,
  };
}

describe("subscription checkout confirmation route", () => {
  const originalStripeSecretKey = process.env.STRIPE_SECRET_KEY;
  const originalProMonthlyPrice = process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY;

  beforeEach(() => {
    process.env.STRIPE_SECRET_KEY = "sk_test_mock";
    process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = "price_pro_monthly";
    mocks.getSessionOrMock.mockResolvedValue(null);
    mocks.checkoutSessionsRetrieve.mockReset();
    mocks.subscriptionsRetrieve.mockReset();
  });

  afterEach(() => {
    if (originalStripeSecretKey === undefined) {
      process.env.STRIPE_SECRET_KEY = undefined;
    } else {
      process.env.STRIPE_SECRET_KEY = originalStripeSecretKey;
    }
    if (originalProMonthlyPrice === undefined) {
      process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = undefined;
    } else {
      process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = originalProMonthlyPrice;
    }
  });

  it("confirms a completed subscription checkout and grants plan credits", async () => {
    const account = await createTestUser({
      id: "test-user-id",
      credits: 0,
      permanentBalance: 0,
    });
    mocks.getSessionOrMock.mockResolvedValue({
      session: { id: "test-session-id", userId: account.id },
      user: { id: account.id, name: account.name, email: account.email },
    });
    mocks.checkoutSessionsRetrieve.mockResolvedValue({
      id: "cs_test_subscription_confirm",
      object: "checkout.session",
      mode: "subscription",
      status: "complete",
      payment_status: "paid",
      customer: "cus_test_subscription",
      client_reference_id: account.id,
      subscription: "sub_test_subscription",
      metadata: {
        userId: account.id,
        planTier: "pro",
        billingInterval: "monthly",
      },
    });
    mocks.subscriptionsRetrieve.mockResolvedValue({
      id: "sub_test_subscription",
      object: "subscription",
      customer: "cus_test_subscription",
      status: "active",
      cancel_at_period_end: false,
      ...currentSubscriptionPeriod(),
      metadata: {
        userId: account.id,
        planTier: "pro",
        billingInterval: "monthly",
      },
      items: {
        object: "list",
        data: [
          {
            id: "si_test",
            object: "subscription_item",
            price: { id: "price_pro_monthly", object: "price" },
          },
        ],
        has_more: false,
        url: "",
      },
    });

    const app = new Hono();
    app.route("/checkout", checkoutRoute);

    const res = await app.request("/checkout/subscription/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: "cs_test_subscription_confirm" }),
    });

    expect(res.status).toBe(200);
    expect(mocks.checkoutSessionsRetrieve).toHaveBeenCalledWith("cs_test_subscription_confirm", {
      expand: ["subscription"],
    });
    expect(mocks.subscriptionsRetrieve).toHaveBeenCalledWith("sub_test_subscription");

    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data).toMatchObject({
      checkoutStatus: "updated",
      entitlementStatus: "granted",
      userId: account.id,
      stripeSubscriptionId: "sub_test_subscription",
    });

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser).toMatchObject({
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionBillingInterval: "monthly",
      subscriptionBalance: 10000,
      credits: 10000,
      stripeCustomerId: "cus_test_subscription",
      stripeSubscriptionId: "sub_test_subscription",
    });
  });

  it("rejects subscription checkout confirmation for another user", async () => {
    const account = await createTestUser({ id: "test-user-id" });
    mocks.getSessionOrMock.mockResolvedValue({
      session: { id: "test-session-id", userId: account.id },
      user: { id: account.id, name: account.name, email: account.email },
    });
    mocks.checkoutSessionsRetrieve.mockResolvedValue({
      id: "cs_test_subscription_other",
      object: "checkout.session",
      mode: "subscription",
      status: "complete",
      payment_status: "paid",
      client_reference_id: "other-user-id",
      metadata: {
        userId: "other-user-id",
        planTier: "pro",
        billingInterval: "monthly",
      },
    });

    const app = new Hono();
    app.route("/checkout", checkoutRoute);

    const res = await app.request("/checkout/subscription/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: "cs_test_subscription_other" }),
    });

    expect(res.status).toBe(403);
    expect(mocks.subscriptionsRetrieve).not.toHaveBeenCalled();
  });
});
