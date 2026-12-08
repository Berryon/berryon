import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { orders } from "../db/schema";
import { createTestUser } from "../test/setup";
import ordersRoute from "./orders";

const mocks = vi.hoisted(() => ({
  getSessionOrMock: vi.fn(),
}));

vi.mock("../lib/mock-session", () => ({
  getSessionOrMock: mocks.getSessionOrMock,
}));

describe("orders route", () => {
  it("returns only completed orders in purchase history", async () => {
    const account = await createTestUser({ id: "test-user-id" });
    mocks.getSessionOrMock.mockResolvedValue({
      session: { id: "test-session-id", userId: account.id },
      user: { id: account.id, name: account.name, email: account.email },
    });

    await db.insert(orders).values([
      {
        userId: account.id,
        packageId: "starter",
        amount: 499,
        currency: "gbp",
        credits: 200,
        status: "pending",
        stripeSessionId: "cs_test_pending",
      },
      {
        userId: account.id,
        packageId: "professional",
        amount: 1999,
        currency: "gbp",
        credits: 1500,
        status: "completed",
        stripeSessionId: "cs_test_completed",
        createdAt: new Date("2026-12-01T00:00:00Z"),
      },
      {
        userId: account.id,
        packageId: "balance_topup",
        amount: 2678,
        currency: "usd",
        balanceMicroUsdGranted: 25_000_000,
        status: "completed",
        stripeSessionId: "cs_test_topup",
        createdAt: new Date("2026-12-09T00:00:00Z"),
      },
    ]);

    const app = new Hono();
    app.route("/orders", ordersRoute);

    const res = await app.request("/orders?page=1&limit=10");

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.orders).toHaveLength(2);
    expect(json.data.orders[0]).toMatchObject({
      packageId: "balance_topup",
      balanceMicroUsdGranted: 25_000_000,
    });
    // Legacy credit packs report their grant converted at $0.01 per credit.
    expect(json.data.orders[1]).toMatchObject({
      packageId: "professional",
      status: "completed",
      stripeSessionId: "cs_test_completed",
      balanceMicroUsdGranted: 15_000_000,
    });
    expect(json.data.orders[1]).not.toHaveProperty("credits");
    expect(json.data.pagination.total).toBe(2);
  });
});
