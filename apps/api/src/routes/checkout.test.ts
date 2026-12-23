import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { orders, user } from "../db/schema";
import { env } from "../env";
import { createTestUser } from "../test/setup";
import checkoutRoute, { buildCheckoutCancelUrl, buildCheckoutSuccessUrl } from "./checkout";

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
  const originalAllowedOrigins = env.ALLOWED_ORIGINS;

  beforeEach(() => {
    process.env.STRIPE_SECRET_KEY = "sk_test_mock";
    mocks.getSessionOrMock.mockResolvedValue(null);
    mocks.checkoutSessionsCreate.mockReset();
    mocks.checkoutSessionsRetrieve.mockReset();
    mocks.billingPortalSessionsCreate.mockReset();
    mocks.checkoutSessionsList.mockReset().mockImplementation(async function* () {});
    mocks.subscriptionsRetrieve.mockReset().mockResolvedValue({ status: "active" });
    mocks.subscriptionsList.mockReset().mockImplementation(async function* () {});
    mocks.checkoutSessionsExpire.mockReset().mockResolvedValue({});
    mocks.customersRetrieve.mockReset().mockImplementation(async (id) => ({ id }));
    mocks.customersCreate.mockReset().mockResolvedValue({ id: "cus_new" });
  });

  afterEach(() => {
    env.ALLOWED_ORIGINS = originalAllowedOrigins;
    process.env.STRIPE_SECRET_KEY = originalStripeSecretKey;
  });

  async function signIn(id: string) {
    const account = await createTestUser({ id });
    mocks.getSessionOrMock.mockResolvedValue({
      session: { id: "test-session-id", userId: account.id },
      user: { id: account.id, name: account.name, email: account.email },
    });
    return account;
  }

  function postCheckout(body: unknown, path = "/checkout") {
    const app = new Hono();
    app.route("/checkout", checkoutRoute);
    return app.request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  describe.each([
    [
      "top-up success",
      buildCheckoutSuccessUrl,
      "recharge=success&session_id={CHECKOUT_SESSION_ID}",
    ],
    ["top-up cancel", buildCheckoutCancelUrl, "recharge=cancelled"],
  ] as const)("%s return URL", (_name, buildUrl, query) => {
    it.each([
      undefined,
      "",
      "//evil.test",
      "/\\evil:test",
      "/\\evil.test",
      "/\n/evil.test",
      "https://evil.test",
      "pricing",
    ])("falls back to /app for missing or unsafe returnPath %s", (returnPath) => {
      expect(buildUrl("https://berryon.ai/", returnPath)).toBe(`https://berryon.ai/app?${query}`);
    });

    it("preserves explicit safe paths, queries, and hashes", () => {
      expect(buildUrl("https://berryon.ai", "/")).toBe(`https://berryon.ai/?${query}`);
      expect(buildUrl("https://berryon.ai", "/pricing")).toBe(
        `https://berryon.ai/pricing?${query}`,
      );
      expect(buildUrl("https://berryon.ai", "/canvas/project-1?from=billing")).toBe(
        `https://berryon.ai/canvas/project-1?from=billing&${query}`,
      );
      expect(buildUrl("https://berryon.ai", "/canvas/project-1#shape-1")).toBe(
        `https://berryon.ai/canvas/project-1?${query}#shape-1`,
      );
      expect(buildUrl("https://berryon.ai", "/app?tab=billing#plans")).toBe(
        `https://berryon.ai/app?tab=billing&${query}#plans`,
      );
    });
  });

  it("creates a top-up checkout that charges exactly the amount and grants the amount", async () => {
    const account = await signIn("test-user-topup");
    mocks.checkoutSessionsCreate.mockResolvedValue({
      id: "cs_test_topup",
      url: "https://checkout.stripe.test/topup",
      amount_total: 2500,
      currency: "usd",
    });

    const res = await postCheckout({ amountUsd: 25 });

    expect(res.status).toBe(200);
    const [params] = mocks.checkoutSessionsCreate.mock.calls[0];
    expect(params).toMatchObject({
      mode: "payment",
      success_url: `${env.FRONTEND_URL.replace(/\/$/, "")}/app?recharge=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${env.FRONTEND_URL.replace(/\/$/, "")}/app?recharge=cancelled`,
      client_reference_id: account.id,
      metadata: {
        userId: account.id,
        packageId: "balance_topup",
        balanceMicroUsd: "25000000",
      },
    });
    expect(params).not.toHaveProperty("discounts");
    expect(params.metadata).not.toHaveProperty("credits");
    expect(params.line_items[0]).toMatchObject({
      price_data: {
        currency: "usd",
        unit_amount: 2500,
        product_data: { description: "$25.00 balance" },
      },
      quantity: 1,
    });

    const [order] = await db
      .select()
      .from(orders)
      .where(eq(orders.stripeSessionId, "cs_test_topup"));
    expect(order).toMatchObject({
      packageId: "balance_topup",
      amount: 2500,
      balanceMicroUsdGranted: 25_000_000,
      credits: 0,
      status: "pending",
    });

    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.checkoutUrl).toBe("https://checkout.stripe.test/topup");
  });

  it("accepts the $5 minimum custom top-up amount", async () => {
    await signIn("test-user-topup-min");
    mocks.checkoutSessionsCreate.mockResolvedValue({
      id: "cs_test_topup_min",
      url: "https://checkout.stripe.test/topup-min",
      amount_total: 500,
      currency: "usd",
    });

    const res = await postCheckout({ amountUsd: 5 });

    expect(res.status).toBe(200);
    const [params] = mocks.checkoutSessionsCreate.mock.calls[0];
    expect(params.line_items[0]).toMatchObject({
      price_data: {
        currency: "usd",
        unit_amount: 500,
        product_data: { description: "$5.00 balance" },
      },
      quantity: 1,
    });
  });

  it.each([
    { amountUsd: 4.99 },
    { amountUsd: 5.001 },
    { amountUsd: 5000.01 },
    { packageId: "starter" },
  ])("rejects %o without creating a Stripe session", async (body) => {
    await signIn(`test-user-invalid-${Math.random().toString(36).slice(2)}`);
    const res = await postCheckout(body);
    expect(res.status).toBe(400);
    expect(mocks.checkoutSessionsCreate).not.toHaveBeenCalled();
  });

  it("no longer sells subscriptions", async () => {
    await signIn("test-user-no-subscription");
    const res = await postCheckout({ tier: "pro", interval: "monthly" }, "/checkout/subscription");
    expect(res.status).toBe(404);
    expect(mocks.checkoutSessionsCreate).not.toHaveBeenCalled();
  });

  it("clears a stale Stripe customer and retries top-up checkout once", async () => {
    const account = await signIn("test-user-stale-customer");
    await db.update(user).set({ stripeCustomerId: "cus_stale" }).where(eq(user.id, account.id));
    mocks.checkoutSessionsCreate
      .mockRejectedValueOnce(
        Object.assign(new Error("No such customer"), {
          type: "StripeInvalidRequestError",
          code: "resource_missing",
          param: "customer",
        }),
      )
      .mockResolvedValueOnce({
        id: "cs_test_topup_retry",
        url: "https://checkout.stripe.test/topup-retry",
      });

    const res = await postCheckout({ amountUsd: 10, returnPath: "/pricing" });

    expect(res.status).toBe(200);
    expect(mocks.checkoutSessionsCreate).toHaveBeenCalledTimes(2);
    expect(mocks.checkoutSessionsCreate.mock.calls[0][0]).toMatchObject({ customer: "cus_stale" });
    expect(mocks.checkoutSessionsCreate.mock.calls[1][0]).toMatchObject({
      customer: undefined,
      customer_creation: "always",
    });
    const [updatedUser] = await db
      .select({ stripeCustomerId: user.stripeCustomerId })
      .from(user)
      .where(eq(user.id, account.id));
    expect(updatedUser.stripeCustomerId).toBeNull();
  });

  it("lets Stripe dynamically choose checkout payment methods from Dashboard settings", async () => {
    await signIn("test-user-dynamic-payment-methods");
    mocks.checkoutSessionsCreate.mockResolvedValue({
      id: "cs_test_dynamic_payment_methods",
      url: "https://checkout.stripe.test/session",
      amount_total: 1095,
      currency: "usd",
    });

    const res = await postCheckout({ amountUsd: 10, returnPath: "/pricing" });

    expect(res.status).toBe(200);
    const [sessionCreateParams] = mocks.checkoutSessionsCreate.mock.calls[0];
    expect(sessionCreateParams).not.toHaveProperty("payment_method_types");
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
      packageId: "balance_topup",
      amount: 1095,
      currency: "usd",
      balanceMicroUsdGranted: 10_000_000,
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
