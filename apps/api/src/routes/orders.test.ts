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
      },
    ]);

    const app = new Hono();
    app.route("/orders", ordersRoute);

    const res = await app.request("/orders?page=1&limit=10");

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.orders).toHaveLength(1);
    expect(json.data.orders[0]).toMatchObject({
      packageId: "professional",
      status: "completed",
      stripeSessionId: "cs_test_completed",
    });
    expect(json.data.pagination.total).toBe(1);
  });
});
