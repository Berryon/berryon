import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { db } from "../db";
import { creditRecords, orders, user } from "../db/schema";
import { createTestUser } from "../test/setup";
import { processPaidCheckoutSession } from "./webhooks";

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

describe("Stripe webhook processing", () => {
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
});
