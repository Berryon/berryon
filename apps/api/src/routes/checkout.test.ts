import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { orders, user } from "../db/schema";
import { env } from "../env";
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
  checkoutSessionsList: vi.fn(),
  checkoutSessionsExpire: vi.fn(),
  customersRetrieve: vi.fn(),
  customersCreate: vi.fn(),
  subscriptionsList: vi.fn(),
  subscriptionsRetrieve: vi.fn(),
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
        list: mocks.checkoutSessionsList,
        expire: mocks.checkoutSessionsExpire,
      },
    },
    customers: { retrieve: mocks.customersRetrieve, create: mocks.customersCreate },
    subscriptions: { list: mocks.subscriptionsList, retrieve: mocks.subscriptionsRetrieve },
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
  const originalEarlyBirdCoupon = process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID;

  beforeEach(() => {
    process.env.STRIPE_SECRET_KEY = "sk_test_mock";
    process.env.STRIPE_PRICE_STARTER = undefined;
    process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = undefined;
    process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = undefined;
    mocks.getSessionOrMock.mockResolvedValue(null);
    mocks.checkoutSessionsCreate.mockReset();
    mocks.checkoutSessionsRetrieve.mockReset();
    mocks.billingPortalSessionsCreate.mockReset();
    mocks.checkoutSessionsList.mockReset().mockImplementation(async function* () {});
    mocks.subscriptionsRetrieve.mockReset().mockResolvedValue({ status: "active" });
    mocks.subscriptionsList.mockReset().mockImplementation(async function* () {});
    mocks.checkoutSessionsExpire.mockReset().mockResolvedValue({});
    mocks.customersRetrieve.mockReset().mockImplementation(async (id) => ({ id }));
    mocks.customersCreate.mockReset().mockResolvedValue({ id: "cus_stable_subscription" });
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
      process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = undefined;
    } else {
      process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = originalEarlyBirdCoupon;
    }
  });

  describe.each([
    [
      "credit success",
      buildCheckoutSuccessUrl,
      "recharge=success&session_id={CHECKOUT_SESSION_ID}",
    ],
    ["credit cancel", buildCheckoutCancelUrl, "recharge=cancelled"],
    [
      "subscription success",
      buildSubscriptionCheckoutSuccessUrl,
      "subscription=success&session_id={CHECKOUT_SESSION_ID}",
    ],
    ["subscription cancel", buildSubscriptionCheckoutCancelUrl, "subscription=cancelled"],
  ] as const)("%s return URL", (_name, buildUrl, query) => {
    it.each([undefined, "", "//evil.test", "/\\evil:test", "https://evil.test", "pricing"])(
      "falls back to /app for missing or unsafe returnPath %s",
      (returnPath) => {
        expect(buildUrl("https://berryon.art/", returnPath)).toBe(
          `https://berryon.art/app?${query}`,
        );
      },
    );

    it("preserves explicit safe paths, queries, and hashes", () => {
      expect(buildUrl("https://berryon.art", "/")).toBe(`https://berryon.art/?${query}`);
      expect(buildUrl("https://berryon.art", "/pricing")).toBe(
        `https://berryon.art/pricing?${query}`,
      );
      expect(buildUrl("https://berryon.art", "/canvas/project-1?from=billing")).toBe(
        `https://berryon.art/canvas/project-1?from=billing&${query}`,
      );
      expect(buildUrl("https://berryon.art", "/canvas/project-1#shape-1")).toBe(
        `https://berryon.art/canvas/project-1?${query}#shape-1`,
      );
      expect(buildUrl("https://berryon.art", "/app?tab=billing#plans")).toBe(
        `https://berryon.art/app?tab=billing&${query}#plans`,
      );
    });
  });

  it("creates a Stripe subscription checkout session with a configured recurring price", async () => {
    process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = "price_pro_monthly";
    process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = "coupon_early_bird_20";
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
      body: JSON.stringify({
        tier: "pro",
        interval: "monthly",
        returnPath: "/pricing?from=billing#plans",
      }),
    });

    expect(res.status).toBe(200);
    const [sessionCreateParams] = mocks.checkoutSessionsCreate.mock.calls[0];
    expect(sessionCreateParams).toMatchObject({
      mode: "subscription",
      success_url: `${env.FRONTEND_URL.replace(/\/$/, "")}/pricing?from=billing&subscription=success&session_id={CHECKOUT_SESSION_ID}#plans`,
      cancel_url: `${env.FRONTEND_URL.replace(/\/$/, "")}/pricing?from=billing&subscription=cancelled#plans`,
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
    mocks.customersRetrieve.mockRejectedValueOnce(
      Object.assign(new Error("No such customer"), { code: "resource_missing" }),
    );
    mocks.checkoutSessionsCreate.mockResolvedValueOnce({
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
    expect(mocks.checkoutSessionsCreate).toHaveBeenCalledTimes(1);
    expect(mocks.checkoutSessionsCreate.mock.calls[0][0]).toMatchObject({
      customer: "cus_stable_subscription",
    });
    const [updatedUser] = await db
      .select({ stripeCustomerId: user.stripeCustomerId })
      .from(user)
      .where(eq(user.id, account.id));
    expect(updatedUser.stripeCustomerId).toBe("cus_stable_subscription");
  });

  it("reuses one payable session for concurrent subscription checkout requests", async () => {
    process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = "price_pro_monthly";
    process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = "coupon_early_bird_20";
    const account = await createTestUser({ id: "duplicate-checkout-user" });
    mocks.getSessionOrMock.mockResolvedValue({ user: account });
    let pending: Record<string, unknown> | undefined;
    mocks.checkoutSessionsCreate.mockImplementation(async (params) => {
      pending = {
        id: "cs_one_payable",
        url: "https://checkout.stripe.test/one",
        mode: "subscription",
        metadata: params.metadata,
      };
      return pending;
    });
    mocks.checkoutSessionsList.mockImplementation(async function* () {
      if (pending) yield pending;
    });
    const app = new Hono().route("/checkout", checkoutRoute);
    const request = () =>
      app.request("/checkout/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier: "pro", interval: "monthly" }),
      });
    const responses = await Promise.all([request(), request()]);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(mocks.checkoutSessionsCreate).toHaveBeenCalledTimes(1);
    expect(mocks.customersCreate).toHaveBeenCalledTimes(1);
    for (const response of responses)
      expect(((await response.json()) as { data: { sessionId: string } }).data.sessionId).toBe(
        "cs_one_payable",
      );
  });

  it("blocks another checkout after Stripe payment completes before its webhook", async () => {
    process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = "price_pro_monthly";
    process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = "coupon_early_bird_20";
    const account = await createTestUser({ id: "checkout-webhook-delay-user" });
    mocks.getSessionOrMock.mockResolvedValue({ user: account });
    mocks.subscriptionsList.mockImplementation(async function* () {
      yield { status: "active" };
    });
    const app = new Hono().route("/checkout", checkoutRoute);
    const response = await app.request("/checkout/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier: "pro", interval: "monthly" }),
    });
    expect(response.status).toBe(409);
    expect(mocks.checkoutSessionsCreate).not.toHaveBeenCalled();
  });

  it("retains the stable customer and releases the lock when Stripe checkout times out", async () => {
    process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = "price_pro_monthly";
    process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = "coupon_early_bird_20";
    const account = await createTestUser({ id: "checkout-timeout-user" });
    mocks.getSessionOrMock.mockResolvedValue({ user: account });
    mocks.checkoutSessionsCreate
      .mockRejectedValueOnce(new Error("Stripe request timed out"))
      .mockResolvedValueOnce({ id: "cs_retry", url: "https://checkout.stripe.test/retry" });
    const app = new Hono().route("/checkout", checkoutRoute);
    const request = () =>
      app.request("/checkout/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier: "pro", interval: "monthly" }),
      });
    expect((await request()).status).toBe(500);
    expect((await request()).status).toBe(200);
    expect(mocks.customersCreate).toHaveBeenCalledTimes(1);
    expect(mocks.checkoutSessionsCreate.mock.calls[1][0].customer).toBe("cus_stable_subscription");
  });

  it.each([false, true])(
    "expires the old plan link before replacement (expiry failure: %s)",
    async (expiryFails) => {
      process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = "price_pro_monthly";
      process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = "coupon_early_bird_20";
      const account = await createTestUser({ id: `checkout-switch-${expiryFails}` });
      mocks.getSessionOrMock.mockResolvedValue({ user: account });
      mocks.checkoutSessionsList.mockImplementation(async function* () {
        yield {
          id: "cs_old_plan",
          mode: "subscription",
          url: "https://checkout.stripe.test/old",
          metadata: { userId: account.id, planTier: "creator", billingInterval: "monthly" },
        };
      });
      if (expiryFails)
        mocks.checkoutSessionsExpire.mockRejectedValueOnce(new Error("Session already completed"));
      mocks.checkoutSessionsCreate.mockResolvedValueOnce({
        id: "cs_new_plan",
        url: "https://checkout.stripe.test/new",
      });
      const response = await new Hono()
        .route("/checkout", checkoutRoute)
        .request("/checkout/subscription", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tier: "pro", interval: "monthly" }),
        });
      expect(mocks.checkoutSessionsExpire).toHaveBeenCalledWith(
        "cs_old_plan",
        {},
        expect.any(Object),
      );
      expect(response.status).toBe(expiryFails ? 500 : 200);
      expect(mocks.checkoutSessionsCreate).toHaveBeenCalledTimes(expiryFails ? 0 : 1);
      if (!expiryFails)
        expect(mocks.checkoutSessionsExpire.mock.invocationCallOrder[0]).toBeLessThan(
          mocks.checkoutSessionsCreate.mock.invocationCallOrder[0],
        );
    },
  );

  it("allows a new checkout after an incomplete subscription actually expires", async () => {
    process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = "price_pro_monthly";
    process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = "coupon_early_bird_20";
    const account = await createTestUser({
      id: "checkout-incomplete-expired",
      subscriptionStatus: "inactive",
      stripeSubscriptionId: "sub_expired",
    });
    mocks.getSessionOrMock.mockResolvedValue({ user: account });
    mocks.subscriptionsRetrieve.mockResolvedValue({ status: "incomplete_expired" });
    mocks.checkoutSessionsCreate.mockResolvedValue({
      id: "cs_new",
      url: "https://checkout.stripe.test/new",
    });
    const response = await new Hono()
      .route("/checkout", checkoutRoute)
      .request("/checkout/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier: "pro", interval: "monthly" }),
      });
    expect(response.status).toBe(200);
  });

  it("recovers a session created by Stripe when the create response times out", async () => {
    process.env.STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY = "price_pro_monthly";
    process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = "coupon_early_bird_20";
    const account = await createTestUser({ id: "checkout-ambiguous-timeout" });
    mocks.getSessionOrMock.mockResolvedValue({ user: account });
    let pending: Record<string, unknown> | undefined;
    mocks.checkoutSessionsList.mockImplementation(async function* () {
      if (pending) yield pending;
    });
    mocks.checkoutSessionsCreate.mockImplementation(async (params) => {
      pending = {
        id: "cs_recovered",
        mode: "subscription",
        url: "https://checkout.stripe.test/recovered",
        metadata: params.metadata,
      };
      throw new Error("Response timed out after Stripe created the session");
    });
    const app = new Hono().route("/checkout", checkoutRoute);
    const request = () =>
      app.request("/checkout/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier: "pro", interval: "monthly" }),
      });
    expect((await request()).status).toBe(500);
    expect((await request()).status).toBe(200);
    expect(mocks.checkoutSessionsCreate).toHaveBeenCalledTimes(1);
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
    process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = "coupon_early_bird_20";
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
      body: JSON.stringify({ packageId: "starter" }),
    });

    expect(res.status).toBe(200);
    const [sessionCreateParams] = mocks.checkoutSessionsCreate.mock.calls[0];
    expect(sessionCreateParams).toMatchObject({
      mode: "payment",
      success_url: `${env.FRONTEND_URL.replace(/\/$/, "")}/app?recharge=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${env.FRONTEND_URL.replace(/\/$/, "")}/app?recharge=cancelled`,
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
    process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID = "coupon_early_bird_20";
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
    expect(mocks.billingPortalSessionsCreate).toHaveBeenCalledWith({
      customer: "cus_test_backfilled",
      return_url: `${env.FRONTEND_URL.replace(/\/$/, "")}/app?tab=billing`,
    });

    const [updatedUser] = await db
      .select({ stripeCustomerId: user.stripeCustomerId })
      .from(user)
      .where(eq(user.id, account.id));
    expect(updatedUser.stripeCustomerId).toBe("cus_test_backfilled");
  });
});
