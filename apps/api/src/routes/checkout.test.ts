import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { orders, user } from "../db/schema";
import { createTestUser } from "../test/setup";
import checkoutRoute, {
  buildCheckoutCancelUrl,
  buildCheckoutSuccessUrl,
  buildSubscriptionCheckoutCancelUrl,
  buildSubscriptionCheckoutSuccessUrl,
} from "./checkout";

const mocks = vi.hoisted(() => ({
  getSessionOrMock: vi.fn(),
  checkoutSessionsCreate: vi.fn(),
  checkoutSessionsRetrieve: vi.fn(),
  billingPortalSessionsCreate: vi.fn(),
}));

vi.mock("../lib/mock-session", () => ({
  getSessionOrMock: mocks.getSessionOrMock,
}));

vi.mock("../lib/stripe", () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        create: mocks.checkoutSessionsCreate,
        retrieve: mocks.checkoutSessionsRetrieve,
      },
    },
    billingPortal: {
      sessions: {
        create: mocks.billingPortalSessionsCreate,
      },
    },
  }),
}));

describe("checkout route", () => {
  const originalStripeSecretKey = process.env.STRIPE_SECRET_KEY;
  const originalStarterPrice = process.env.STRIPE_PRICE_STARTER;
  const originalProMonthlyPrice = process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY;
  const originalEarlyBirdCoupon = process.env.STRIPE_EARLY_BIRD_COUPON_ID;
  const originalLegacyEarlyBirdCoupon = process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID;

  beforeEach(() => {
    process.env.STRIPE_SECRET_KEY = "sk_test_mock";
    process.env.STRIPE_PRICE_STARTER = undefined;
    process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = undefined;
    process.env.STRIPE_EARLY_BIRD_COUPON_ID = undefined;
    process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = undefined;
    mocks.getSessionOrMock.mockResolvedValue(null);
    mocks.checkoutSessionsCreate.mockReset();
    mocks.checkoutSessionsRetrieve.mockReset();
    mocks.billingPortalSessionsCreate.mockReset();
  });

  afterEach(() => {
    process.env.STRIPE_SECRET_KEY = originalStripeSecretKey;
    process.env.STRIPE_PRICE_STARTER = originalStarterPrice;
    if (originalProMonthlyPrice === undefined) {
      process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = undefined;
    } else {
      process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = originalProMonthlyPrice;
    }
    if (originalEarlyBirdCoupon === undefined) {
      process.env.STRIPE_EARLY_BIRD_COUPON_ID = undefined;
    } else {
      process.env.STRIPE_EARLY_BIRD_COUPON_ID = originalEarlyBirdCoupon;
    }
    if (originalLegacyEarlyBirdCoupon === undefined) {
      process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = undefined;
    } else {
      process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = originalLegacyEarlyBirdCoupon;
    }
  });

  it("builds checkout success urls for home and safe return paths", () => {
    expect(buildCheckoutSuccessUrl("https://berryon.art/")).toBe(
      "https://berryon.art/?recharge=success&session_id={CHECKOUT_SESSION_ID}",
    );
    expect(buildCheckoutSuccessUrl("https://berryon.art", "/canvas/project-1")).toBe(
      "https://berryon.art/canvas/project-1?recharge=success&session_id={CHECKOUT_SESSION_ID}",
    );
    expect(buildCheckoutSuccessUrl("https://berryon.art", "/canvas/project-1?from=billing")).toBe(
      "https://berryon.art/canvas/project-1?from=billing&recharge=success&session_id={CHECKOUT_SESSION_ID}",
    );
    expect(buildCheckoutSuccessUrl("https://berryon.art", "/canvas/project-1#shape-1")).toBe(
      "https://berryon.art/canvas/project-1?recharge=success&session_id={CHECKOUT_SESSION_ID}#shape-1",
    );
  });

  it("builds checkout cancel urls for home and safe return paths", () => {
    expect(buildCheckoutCancelUrl("https://berryon.art/")).toBe(
      "https://berryon.art/?recharge=cancelled",
    );
    expect(buildCheckoutCancelUrl("https://berryon.art", "/canvas/project-1?from=billing")).toBe(
      "https://berryon.art/canvas/project-1?from=billing&recharge=cancelled",
    );
    expect(buildCheckoutCancelUrl("https://berryon.art", "/canvas/project-1#shape-1")).toBe(
      "https://berryon.art/canvas/project-1?recharge=cancelled#shape-1",
    );
  });

  it("falls back to home for unsafe return paths", () => {
    expect(buildCheckoutSuccessUrl("https://berryon.art", "//evil.test")).toBe(
      "https://berryon.art/?recharge=success&session_id={CHECKOUT_SESSION_ID}",
    );
    expect(buildCheckoutSuccessUrl("https://berryon.art", "/\\evil:test")).toBe(
      "https://berryon.art/?recharge=success&session_id={CHECKOUT_SESSION_ID}",
    );
    expect(buildCheckoutCancelUrl("https://berryon.art", "https://evil.test")).toBe(
      "https://berryon.art/?recharge=cancelled",
    );
  });

  it("builds subscription checkout urls for safe return paths", () => {
    expect(buildSubscriptionCheckoutSuccessUrl("https://berryon.art", "/canvas/project-1")).toBe(
      "https://berryon.art/canvas/project-1?subscription=success&session_id={CHECKOUT_SESSION_ID}",
    );
    expect(
      buildSubscriptionCheckoutCancelUrl("https://berryon.art", "/canvas/project-1?from=billing"),
    ).toBe("https://berryon.art/canvas/project-1?from=billing&subscription=cancelled");
  });

  it("creates a Stripe subscription checkout session with a configured recurring price", async () => {
    process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = "price_pro_monthly";
    process.env.STRIPE_EARLY_BIRD_COUPON_ID = "coupon_early_bird_20";
    process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = "coupon_legacy_20";
    const account = await createTestUser({ id: "test-user-id" });
    mocks.getSessionOrMock.mockResolvedValue({
      session: { id: "test-session-id", userId: account.id },
      user: { id: account.id, name: account.name, email: account.email },
    });
    mocks.checkoutSessionsCreate.mockResolvedValue({
      id: "cs_test_subscription",
      url: "https://checkout.stripe.test/subscription",
    });

    const app = new Hono();
    app.route("/checkout", checkoutRoute);

    const res = await app.request("/checkout/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier: "pro", interval: "monthly", returnPath: "/pricing" }),
    });

    expect(res.status).toBe(200);
    const [sessionCreateParams] = mocks.checkoutSessionsCreate.mock.calls[0];
    expect(sessionCreateParams).toMatchObject({
      mode: "subscription",
      line_items: [{ price: "price_pro_monthly", quantity: 1 }],
      discounts: [{ coupon: "coupon_early_bird_20" }],
      client_reference_id: account.id,
      metadata: {
        userId: account.id,
        planTier: "pro",
        billingInterval: "monthly",
        earlyBirdDiscountPercent: "20",
      },
      subscription_data: {
        metadata: {
          userId: account.id,
          planTier: "pro",
          billingInterval: "monthly",
          earlyBirdDiscountPercent: "20",
        },
      },
    });
    expect(sessionCreateParams).not.toHaveProperty("customer_creation");

    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.checkoutUrl).toBe("https://checkout.stripe.test/subscription");
  });

  it("clears a stale Stripe customer and retries subscription checkout once", async () => {
    process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = "price_pro_monthly";
    process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = "coupon_early_bird_20";
    const account = await createTestUser({ id: "test-user-stale-customer" });
    await db.update(user).set({ stripeCustomerId: "cus_stale" }).where(eq(user.id, account.id));
    mocks.getSessionOrMock.mockResolvedValue({
      session: { id: "test-session-id", userId: account.id },
      user: { id: account.id, name: account.name, email: account.email },
    });
    mocks.checkoutSessionsCreate
      .mockRejectedValueOnce(
        Object.assign(new Error("No such customer"), {
          type: "StripeInvalidRequestError",
          code: "resource_missing",
          param: "customer",
        }),
      )
      .mockResolvedValueOnce({
        id: "cs_test_subscription_retry",
        url: "https://checkout.stripe.test/subscription-retry",
      });

    const app = new Hono();
    app.route("/checkout", checkoutRoute);

    const res = await app.request("/checkout/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier: "pro", interval: "monthly", returnPath: "/pricing" }),
    });

    expect(res.status).toBe(200);
    expect(mocks.checkoutSessionsCreate).toHaveBeenCalledTimes(2);
    expect(mocks.checkoutSessionsCreate.mock.calls[0][0]).toMatchObject({
      customer: "cus_stale",
    });
    expect(mocks.checkoutSessionsCreate.mock.calls[1][0]).toMatchObject({
      customer: undefined,
    });
    expect(mocks.checkoutSessionsCreate.mock.calls[1][0]).not.toHaveProperty("customer_creation");

    const [updatedUser] = await db
      .select({ stripeCustomerId: user.stripeCustomerId })
      .from(user)
      .where(eq(user.id, account.id));
    expect(updatedUser.stripeCustomerId).toBeNull();
  });

  it("rejects subscription checkout when the user already has a managed subscription", async () => {
    process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = "price_pro_monthly";
    process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = "coupon_early_bird_20";
    const account = await createTestUser({
      id: "test-user-id",
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionBillingInterval: "monthly",
      stripeSubscriptionId: "sub_test_current",
    });
    mocks.getSessionOrMock.mockResolvedValue({
      session: { id: "test-session-id", userId: account.id },
      user: { id: account.id, name: account.name, email: account.email },
    });

    const app = new Hono();
    app.route("/checkout", checkoutRoute);

    const res = await app.request("/checkout/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier: "pro", interval: "monthly", returnPath: "/pricing" }),
    });

    expect(res.status).toBe(409);
    expect(mocks.checkoutSessionsCreate).not.toHaveBeenCalled();

    const json: any = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("SUBSCRIPTION_ALREADY_EXISTS");
  });

  it("rejects subscription checkout while a Stripe subscription is waiting for invoice payment", async () => {
    process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = "price_pro_monthly";
    process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = "coupon_early_bird_20";
    const account = await createTestUser({
      id: "test-user-id",
      planTier: "pro",
      subscriptionStatus: "inactive",
      subscriptionBillingInterval: "monthly",
      stripeSubscriptionId: "sub_test_pending_invoice",
    });
    mocks.getSessionOrMock.mockResolvedValue({
      session: { id: "test-session-id", userId: account.id },
      user: { id: account.id, name: account.name, email: account.email },
    });

    const app = new Hono();
    app.route("/checkout", checkoutRoute);

    const res = await app.request("/checkout/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier: "pro", interval: "monthly", returnPath: "/pricing" }),
    });

    expect(res.status).toBe(409);
    expect(mocks.checkoutSessionsCreate).not.toHaveBeenCalled();

    const json: any = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("SUBSCRIPTION_ALREADY_EXISTS");
  });

  it("rejects subscription checkout when the early bird coupon is missing", async () => {
    process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = "price_pro_monthly";
    const account = await createTestUser({ id: "test-user-id" });
    mocks.getSessionOrMock.mockResolvedValue({
      session: { id: "test-session-id", userId: account.id },
      user: { id: account.id, name: account.name, email: account.email },
    });

    const app = new Hono();
    app.route("/checkout", checkoutRoute);

    const res = await app.request("/checkout/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier: "pro", interval: "monthly", returnPath: "/pricing" }),
    });

    expect(res.status).toBe(503);
    expect(mocks.checkoutSessionsCreate).not.toHaveBeenCalled();
  });

  it("creates a Stripe payment checkout session for a credit pack", async () => {
    process.env.STRIPE_EARLY_BIRD_COUPON_ID = "coupon_early_bird_20";
    const account = await createTestUser({ id: "test-user-id" });
    mocks.getSessionOrMock.mockResolvedValue({
      session: { id: "test-session-id", userId: account.id },
      user: { id: account.id, name: account.name, email: account.email },
    });
    mocks.checkoutSessionsCreate.mockResolvedValue({
      id: "cs_test_credit_pack",
      url: "https://checkout.stripe.test/credit-pack",
      amount_total: 960,
      currency: "usd",
    });

    const app = new Hono();
    app.route("/checkout", checkoutRoute);

    const res = await app.request("/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ packageId: "starter", returnPath: "/pricing" }),
    });

    expect(res.status).toBe(200);
    const [sessionCreateParams] = mocks.checkoutSessionsCreate.mock.calls[0];
    expect(sessionCreateParams).toMatchObject({
      mode: "payment",
      client_reference_id: account.id,
      metadata: {
        userId: account.id,
        packageId: "starter",
        credits: "1000",
      },
      discounts: [{ coupon: "coupon_early_bird_20" }],
    });
    expect(sessionCreateParams.line_items[0]).toMatchObject({
      price_data: {
        currency: "usd",
        unit_amount: 1200,
      },
      quantity: 1,
    });

    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.checkoutUrl).toBe("https://checkout.stripe.test/credit-pack");
  });

  it("lets Stripe dynamically choose checkout payment methods from Dashboard settings", async () => {
    process.env.STRIPE_EARLY_BIRD_COUPON_ID = "coupon_early_bird_20";
    const account = await createTestUser({ id: "test-user-dynamic-payment-methods" });
    mocks.getSessionOrMock.mockResolvedValue({
      session: { id: "test-session-id", userId: account.id },
      user: { id: account.id, name: account.name, email: account.email },
    });
    mocks.checkoutSessionsCreate.mockResolvedValue({
      id: "cs_test_dynamic_payment_methods",
      url: "https://checkout.stripe.test/session",
      amount_total: 499,
      currency: "gbp",
    });

    const app = new Hono();
    app.route("/checkout", checkoutRoute);

    const res = await app.request("/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ packageId: "starter", returnPath: "/pricing" }),
    });

    expect(res.status).toBe(200);
    const [sessionCreateParams] = mocks.checkoutSessionsCreate.mock.calls[0];
    expect(sessionCreateParams).not.toHaveProperty("payment_method_types");
  });

  it("rejects credit pack checkout when the early bird coupon is missing", async () => {
    const account = await createTestUser({ id: "test-user-missing-credit-coupon" });
    mocks.getSessionOrMock.mockResolvedValue({
      session: { id: "test-session-id", userId: account.id },
      user: { id: account.id, name: account.name, email: account.email },
    });

    const app = new Hono();
    app.route("/checkout", checkoutRoute);

    const res = await app.request("/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ packageId: "starter", returnPath: "/pricing" }),
    });

    expect(res.status).toBe(503);
    expect(mocks.checkoutSessionsCreate).not.toHaveBeenCalled();
  });

  it("backfills a Stripe customer from purchase history before opening the billing portal", async () => {
    const account = await createTestUser({ id: "test-user-id" });
    mocks.getSessionOrMock.mockResolvedValue({
      session: { id: "test-session-id", userId: account.id },
      user: { id: account.id, name: account.name, email: account.email },
    });
    mocks.checkoutSessionsRetrieve.mockResolvedValue({
      id: "cs_test_completed",
      customer: "cus_test_backfilled",
    });
    mocks.billingPortalSessionsCreate.mockResolvedValue({
      url: "https://billing.stripe.test/session",
    });

    await db.insert(orders).values({
      userId: account.id,
      packageId: "starter",
      amount: 900,
      currency: "usd",
      credits: 1000,
      status: "completed",
      stripeSessionId: "cs_test_completed",
    });

    const app = new Hono();
    app.route("/checkout", checkoutRoute);

    const res = await app.request("/checkout/manage", { method: "POST" });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.portalUrl).toBe("https://billing.stripe.test/session");
    expect(mocks.checkoutSessionsRetrieve).toHaveBeenCalledWith("cs_test_completed");
    expect(mocks.billingPortalSessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({ customer: "cus_test_backfilled" }),
    );

    const [updatedUser] = await db
      .select({ stripeCustomerId: user.stripeCustomerId })
      .from(user)
      .where(eq(user.id, account.id));
    expect(updatedUser.stripeCustomerId).toBe("cus_test_backfilled");
  });
});
