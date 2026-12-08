import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { balanceLedger, orders, user } from "../db/schema";
import { createTestUser } from "../test/setup";
import checkoutConfirmRoute from "./checkout-confirm";
import {
  checkoutSession,
  stripeSubscription,
  subscriptionCheckoutSession,
} from "./stripe-webhook-test-fixtures";

const mocks = vi.hoisted(() => ({
  getSessionOrMock: vi.fn(),
  retrieve: vi.fn(),
  retrieveSubscription: vi.fn(),
}));
vi.mock("../lib/mock-session", () => ({ getSessionOrMock: mocks.getSessionOrMock }));
vi.mock("../lib/stripe", () => ({
  getStripe: () => ({
    checkout: { sessions: { retrieve: mocks.retrieve } },
    subscriptions: { retrieve: mocks.retrieveSubscription },
  }),
}));
const app = new Hono().route("/checkout/confirm", checkoutConfirmRoute);
const confirm = () =>
  app.request("/checkout/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId: "cs_test_paid" }),
  });

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_synthetic");
  mocks.getSessionOrMock.mockResolvedValue({ user: { id: "test-user-id" } });
  mocks.retrieve.mockReset();
  mocks.retrieveSubscription.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("checkout payment confirmation", () => {
  it("returns a stable real order ID and Stripe amount only after fulfillment", async () => {
    await createTestUser({ id: "test-user-id", balanceMicroUsd: 0 });
    mocks.retrieve.mockResolvedValue(
      checkoutSession({ status: "complete", customer: "cus_test_paid" }),
    );
    const first = await confirm();
    const second = await confirm();
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const [order] = await db.select().from(orders);
    const expected = {
      confirmed: true,
      transactionId: order.id,
      kind: "balance",
      amount: 1095,
      currency: "usd",
    };
    expect(((await first.json()) as { data: unknown }).data).toEqual(expected);
    expect(((await second.json()) as { data: unknown }).data).toEqual(expected);
    expect(await db.select().from(balanceLedger)).toHaveLength(1);
  });

  it.each(["open", "complete"] as const)(
    "does not confirm an unpaid %s checkout",
    async (status) => {
      mocks.retrieve.mockResolvedValue(checkoutSession({ status, payment_status: "unpaid" }));
      expect((await confirm()).status).toBe(409);
      expect(await db.select().from(orders)).toHaveLength(0);
    },
  );

  it("rejects another user's session before fulfillment", async () => {
    mocks.getSessionOrMock.mockResolvedValue({ user: { id: "other-user" } });
    mocks.retrieve.mockResolvedValue(checkoutSession({ status: "complete" }));
    expect((await confirm()).status).toBe(403);
    expect(await db.select().from(balanceLedger)).toHaveLength(0);
  });

  it("confirms a legacy subscription checkout using the live subscription without a grant", async () => {
    await createTestUser({ id: "test-user-id", balanceMicroUsd: 0 });
    mocks.retrieve.mockResolvedValue(
      subscriptionCheckoutSession({
        status: "complete",
        payment_status: "paid",
        amount_total: 2900,
        currency: "usd",
      }),
    );
    mocks.retrieveSubscription.mockResolvedValue(stripeSubscription());
    const response = await confirm();
    expect(response.status).toBe(200);
    expect(((await response.json()) as { data: unknown }).data).toMatchObject({
      confirmed: true,
      kind: "subscription",
      transactionId: "cs_test_subscription",
      amount: 2900,
    });
    expect((await db.select().from(user))[0]).toMatchObject({
      subscriptionStatus: "active",
      balanceMicroUsd: 0,
    });
    expect(await db.select().from(balanceLedger)).toHaveLength(0);
  });

  it("does not report a canceled subscription as successfully confirmed", async () => {
    await createTestUser({ id: "test-user-id" });
    mocks.retrieve.mockResolvedValue(
      subscriptionCheckoutSession({ status: "complete", payment_status: "paid" }),
    );
    mocks.retrieveSubscription.mockResolvedValue(stripeSubscription({ status: "canceled" }));
    expect((await confirm()).status).toBe(409);
  });
});
