/**
 * Bug class: a paid top-up credited twice, never credited, or credited to a replaced billing
 * customer when Stripe events, retries, and the return-page confirmation race.
 * Guards: dfd12a8f5 (recoverable checkout fulfillment), 2436f0f2f (reconcile checkout returns),
 * and the Stripe event recovery fixes covered by stripe-webhook-recovery.test.ts (exactly-once
 * grants across distinct concurrent events, single claimant of a failed event, stable customer).
 *
 * Model-based property: a random mix of `checkout.session.completed` and
 * `checkout.session.async_payment_succeeded` deliveries (duplicate and distinct event IDs, some
 * previously failed), plus return-page confirmations, run concurrently in random order, with
 * Stripe-style redelivery of anything retryable. Afterwards the balance grew by the paid amount
 * exactly once if and only if the payment succeeded, with one ledger row and one completed order.
 */

import { and, eq } from "drizzle-orm";
import fc from "fast-check";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { balanceLedger, orders, stripeWebhookEvents, user } from "../db/schema";
import { createTestUser } from "../test/setup";
import checkoutConfirmRoute from "./checkout-confirm";
import { checkoutSession, stripeEvent } from "./stripe-webhook-test-fixtures";
import { processStripeCreditWebhookEvent } from "./webhooks";

const mocks = vi.hoisted(() => ({
  getSessionOrMock: vi.fn(),
  retrieve: vi.fn(),
}));
vi.mock("../lib/mock-session", () => ({ getSessionOrMock: mocks.getSessionOrMock }));
vi.mock("../lib/stripe", () => ({
  getStripe: () => ({ checkout: { sessions: { retrieve: mocks.retrieve } } }),
}));
beforeEach(() => vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_synthetic"));
afterEach(() => vi.unstubAllEnvs());

const RUNS = Number(process.env.STRIPE_FULFILLMENT_PROPERTY_RUNS ?? 15);
const GRANT_MICRO_USD = 10_000_000;
const INITIAL_MICRO_USD = 1_234_567;

type Delivery =
  | { kind: "completed"; copy: number; previouslyFailed: boolean }
  | { kind: "asyncSucceeded"; copy: number; previouslyFailed: boolean }
  | { kind: "confirm" };

const delivery: fc.Arbitrary<Delivery> = fc.oneof(
  fc.record({
    kind: fc.constant("completed" as const),
    copy: fc.integer({ min: 0, max: 1 }),
    previouslyFailed: fc.boolean(),
  }),
  fc.record({
    kind: fc.constant("asyncSucceeded" as const),
    copy: fc.integer({ min: 0, max: 1 }),
    previouslyFailed: fc.boolean(),
  }),
  fc.constant({ kind: "confirm" as const }),
);

describe("Stripe top-up fulfillment properties", () => {
  it("credits a paid top-up exactly once across racing events, retries, and confirmations", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(delivery, { minLength: 1, maxLength: 6 }),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        async (plan, asyncPayment, pendingOrder, stableCustomer) => {
          const nonce = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
          const userId = `prop-user-${nonce}`;
          const sessionId = `cs_prop_${nonce}`;
          await createTestUser({ id: userId, balanceMicroUsd: INITIAL_MICRO_USD });
          if (stableCustomer) {
            await db
              .update(user)
              .set({ stripeCustomerId: `cus_stable_${nonce}` })
              .where(eq(user.id, userId));
          }
          if (pendingOrder) {
            await db.insert(orders).values({
              userId,
              packageId: "balance_topup",
              amount: 1000,
              currency: "usd",
              balanceMicroUsdGranted: GRANT_MICRO_USD,
              status: "pending",
              stripeSessionId: sessionId,
            });
          }

          // An async payment method completes checkout unpaid and succeeds later, if ever.
          const asyncSettled = plan.some((d) => d.kind === "asyncSucceeded");
          const session = (paid: boolean) =>
            checkoutSession({
              id: sessionId,
              // Checkout itself is complete; an async payment method may still be unpaid.
              status: "complete",
              amount_total: 1000,
              customer: `cus_event_${nonce}`,
              payment_status: paid ? "paid" : "unpaid",
              metadata: {
                userId,
                packageId: "balance_topup",
                balanceMicroUsd: String(GRANT_MICRO_USD),
              },
            });
          const effective = plan.filter((d) => d.kind !== "asyncSucceeded" || asyncPayment);
          const paidInTheEnd = !asyncPayment || asyncSettled;
          const expectGrant =
            effective.length > 0 &&
            (asyncPayment
              ? asyncSettled
              : effective.some((d) => d.kind === "completed" || d.kind === "confirm"));

          mocks.getSessionOrMock.mockResolvedValue({ user: { id: userId } });
          mocks.retrieve.mockImplementation(async () => session(paidInTheEnd));

          const send = async (d: Delivery): Promise<"done" | "retry"> => {
            if (d.kind === "confirm") {
              const app = new Hono().route("/checkout/confirm", checkoutConfirmRoute);
              const response = await app.request("/checkout/confirm", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ sessionId }),
              });
              return response.status >= 500 ? "retry" : "done";
            }
            const type =
              d.kind === "completed"
                ? "checkout.session.completed"
                : "checkout.session.async_payment_succeeded";
            const event = stripeEvent(
              type,
              session(d.kind === "asyncSucceeded" || !asyncPayment),
              `evt_${nonce}_${d.kind}_${d.copy}`,
            );
            try {
              const result = await processStripeCreditWebhookEvent(event);
              return result.status === "already_processing" ? "retry" : "done";
            } catch {
              return "retry";
            }
          };

          for (const d of effective) {
            if (d.kind === "confirm" || !d.previouslyFailed) continue;
            const type =
              d.kind === "completed"
                ? "checkout.session.completed"
                : "checkout.session.async_payment_succeeded";
            await db
              .insert(stripeWebhookEvents)
              .values({
                stripeEventId: `evt_${nonce}_${d.kind}_${d.copy}`,
                type,
                processingStatus: "failed",
              })
              .onConflictDoNothing();
          }

          // Everything arrives at once; Stripe then redelivers whatever was retryable.
          let pending = effective;
          for (let round = 0; pending.length > 0 && round < 5; round += 1) {
            const results = await Promise.all(pending.map(send));
            pending = pending.filter((_, index) => results[index] === "retry");
          }
          const context = JSON.stringify({ plan, asyncPayment, pendingOrder, stableCustomer });
          expect(pending, `deliveries still retrying: ${context}`).toEqual([]);

          const [account] = await db.select().from(user).where(eq(user.id, userId));
          const ledger = await db
            .select()
            .from(balanceLedger)
            .where(and(eq(balanceLedger.userId, userId), eq(balanceLedger.type, "purchase")));
          const sessionOrders = await db
            .select()
            .from(orders)
            .where(eq(orders.stripeSessionId, sessionId));

          expect(account.balanceMicroUsd, context).toBe(
            INITIAL_MICRO_USD + (expectGrant ? GRANT_MICRO_USD : 0),
          );
          expect(ledger.length, context).toBe(expectGrant ? 1 : 0);
          expect(sessionOrders.filter((o) => o.status === "completed").length, context).toBe(
            expectGrant ? 1 : 0,
          );
          expect(sessionOrders.length, context).toBe(expectGrant || pendingOrder ? 1 : 0);
          expect(account.hasPurchased, context).toBe(expectGrant);
          // A completed recharge never replaces the customer that owns the subscription.
          if (stableCustomer) expect(account.stripeCustomerId, context).toBe(`cus_stable_${nonce}`);
          else if (expectGrant)
            expect(account.stripeCustomerId, context).toBe(`cus_event_${nonce}`);
        },
      ),
      { numRuns: RUNS },
    );
  }, 180_000);
});
