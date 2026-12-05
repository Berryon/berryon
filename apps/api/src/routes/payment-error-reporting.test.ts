import * as SentrySdk from "@sentry/hono/node";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import checkoutRoute from "./checkout";
import webhooksRoute from "./webhooks";

const mocks = vi.hoisted(() => ({
  captureException: vi.fn(),
  getSessionOrMock: vi.fn(),
  create: vi.fn(),
  retrieve: vi.fn(),
  portal: vi.fn(),
  subscriptionCheckout: vi.fn(),
  constructEvent: vi.fn(),
  reserveEvent: vi.fn(),
  markFailed: vi.fn(),
  processPayment: vi.fn(),
  processSubscription: vi.fn(),
  checkRateLimit: vi.fn(),
}));

vi.mock("../sentry", () => ({ Sentry: { captureException: mocks.captureException } }));
vi.mock("../db", () => ({
  db: {
    select: () => ({
      from: () => ({ where: async () => [{ stripeCustomerId: "cus_fixture" }] }),
    }),
  },
}));
vi.mock("../lib/mock-session", () => ({ getSessionOrMock: mocks.getSessionOrMock }));
vi.mock("../lib/allowed-origins", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/allowed-origins")>()),
  getRequestFrontendOrigin: () => "https://fixture.invalid",
}));
vi.mock("../lib/rate-limit", () => ({
  CHECKOUT_LIMIT: {},
  checkRateLimit: mocks.checkRateLimit,
  getCheckoutRateLimitKey: () => "fixture",
}));
vi.mock("../lib/subscription-checkout", () => ({
  getOrCreateSubscriptionCheckout: mocks.subscriptionCheckout,
}));
vi.mock("../lib/stripe", () => ({
  getStripe: () => ({
    checkout: { sessions: { create: mocks.create, retrieve: mocks.retrieve } },
    billingPortal: { sessions: { create: mocks.portal } },
    webhooks: { constructEvent: mocks.constructEvent },
  }),
}));
vi.mock("./stripe-webhook-events", () => ({
  reserveStripeWebhookEvent: mocks.reserveEvent,
  markStripeWebhookEventFailed: mocks.markFailed,
  markStripeWebhookEventProcessed: vi.fn(),
}));
vi.mock("./stripe-webhook-processing", () => ({
  processPaidCheckoutSession: mocks.processPayment,
  processSubscriptionCheckoutSession: mocks.processSubscription,
  processPaidSubscriptionEntitlement: vi.fn(),
  processPaidSubscriptionInvoice: vi.fn(),
  processStripeSubscription: vi.fn(),
  processSubscriptionPaymentProblem: vi.fn(),
}));

const app = new Hono().route("/checkout", checkoutRoute).route("/webhooks", webhooksRoute);
const failure = new Error("Controlled payment provider failure");
const session = { user: { id: "fixture-user" } };

function post(path: string, body: unknown = {}, signed = true) {
  return app.request(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(signed ? { "stripe-signature": "fixture-signature" } : {}),
    },
    body: JSON.stringify(body),
  });
}

describe("caught payment error reporting without database access", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fixture");
    vi.stubEnv("STRIPE_SUBSCRIPTION_PRICE_STARTER_MONTHLY", "price_fixture");
    vi.stubEnv("STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID", "coupon_fixture");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_fixture");
    vi.stubEnv("STRIPE_SUBSCRIPTION_WEBHOOK_SECRET", "whsec_subscription_fixture");
    vi.stubEnv("BETA_MODE", "false");
    mocks.getSessionOrMock.mockResolvedValue(session);
    mocks.checkRateLimit.mockReturnValue({ limited: false });
    mocks.reserveEvent.mockResolvedValue("reserved");
    mocks.markFailed.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each([
    ["/checkout", { packageId: "starter" }, "create_credit_checkout", mocks.create],
    [
      "/checkout/subscription",
      { tier: "starter", interval: "monthly" },
      "create_subscription_checkout",
      mocks.subscriptionCheckout,
    ],
    ["/checkout/manage", {}, "create_billing_portal", mocks.portal],
    ["/checkout/confirm", { sessionId: "cs_fixture" }, "confirm_checkout", mocks.retrieve],
    [
      "/checkout/subscription/confirm",
      { sessionId: "cs_fixture" },
      "confirm_subscription_checkout",
      mocks.retrieve,
    ],
  ])("captures an unexpected %s failure exactly once", async (path, body, action, provider) => {
    provider.mockRejectedValue(failure);
    const response = await post(path, body);
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      success: false,
      error: { code: "INTERNAL_ERROR" },
    });
    expect(mocks.captureException).toHaveBeenCalledExactlyOnceWith(failure, {
      tags: { payment_action: action },
    });
  });

  it.each([
    ["/webhooks/stripe", "payment", "process_credit_webhook", mocks.processPayment],
    [
      "/webhooks/stripe/subscriptions",
      "subscription",
      "process_subscription_webhook",
      mocks.processSubscription,
    ],
  ])(
    "captures %s processing failure once after the inner rethrow",
    async (path, mode, action, run) => {
      mocks.constructEvent.mockReturnValue({
        id: "evt_fixture",
        type: "checkout.session.completed",
        created: 1,
        livemode: false,
        data: { object: { mode } },
      });
      run.mockRejectedValue(failure);
      expect((await post(path)).status).toBe(500);
      expect(mocks.markFailed).toHaveBeenCalledExactlyOnceWith("evt_fixture", failure);
      expect(mocks.captureException).toHaveBeenCalledExactlyOnceWith(failure, {
        tags: { payment_action: action, stripe_event_type: "checkout.session.completed" },
      });
    },
  );

  it.each(["/webhooks/stripe", "/webhooks/stripe/subscriptions"])(
    "does not capture an invalid signature for %s",
    async (path) => {
      mocks.constructEvent.mockImplementation(() => {
        throw failure;
      });
      expect((await post(path)).status).toBe(400);
      expect(mocks.captureException).not.toHaveBeenCalled();
      expect(mocks.reserveEvent).not.toHaveBeenCalled();
    },
  );

  it("does not capture expected authentication, configuration, rate, or pending responses", async () => {
    const body = { tier: "starter", interval: "monthly" };
    mocks.getSessionOrMock.mockResolvedValueOnce(null);
    expect((await post("/checkout/subscription", body)).status).toBe(401);
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    expect((await post("/checkout/subscription", body)).status).toBe(503);
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fixture");
    mocks.checkRateLimit.mockReturnValueOnce({ limited: true, resetMs: 1000 });
    expect((await post("/checkout/subscription", body)).status).toBe(429);
    mocks.retrieve.mockResolvedValue({ metadata: { userId: session.user.id }, status: "open" });
    expect((await post("/checkout/confirm", { sessionId: "cs_fixture" })).status).toBe(409);
    expect((await post("/webhooks/stripe", {}, false)).status).toBe(400);
    expect(mocks.captureException).not.toHaveBeenCalled();
  });

  it("leaves unhandled request exceptions to the existing Hono SDK path", async () => {
    const eventTypes: string[] = [];
    SentrySdk.init({
      dsn: "https://public@fixture.invalid/1",
      defaultIntegrations: false,
      tracesSampleRate: 0,
      transport: () => ({
        send: async (envelope) => {
          eventTypes.push(...envelope[1].map(([header]) => header.type));
          return { statusCode: 200 };
        },
        flush: async () => true,
      }),
    });
    try {
      const unhandledApp = new Hono();
      unhandledApp.use("*", SentrySdk.sentry(unhandledApp));
      unhandledApp.onError((_error, c) => c.json({ success: false }, 500));
      unhandledApp.get("/unhandled", () => {
        throw failure;
      });
      expect((await unhandledApp.request("/unhandled")).status).toBe(500);
      await SentrySdk.flush(2000);
      expect(eventTypes.filter((type) => type === "event")).toHaveLength(1);
      expect(mocks.captureException).not.toHaveBeenCalled();
    } finally {
      await SentrySdk.close(2000);
    }
  });
});
