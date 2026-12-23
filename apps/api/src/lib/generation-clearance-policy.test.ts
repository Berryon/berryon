import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { orders, user } from "../db/schema";
import { createTestUser } from "../test/setup";
import { requiresGenerationClearance } from "./generation-clearance-policy";
import {
  registerSecurityPolicyProvider,
  resetSecurityPolicyProvider,
} from "./security-policy-registry";

const owner = "clearance-fixture";
const decide = () => requiresGenerationClearance(owner, "test-session", "app");

async function tasks(date: Date, count = 1, status = "succeeded") {
  await db.execute(sql`insert into generation_tasks
    (user_id, type, status, request_payload, provider, provider_model, created_at)
    select ${owner}, 'image_generate', ${status}::generation_task_status, '{}'::jsonb,
      'fixture', 'fixture', ${date.toISOString()}::timestamptz from generate_series(1, ${count}::int)`);
}

describe("generation clearance policy", () => {
  beforeEach(async () => {
    registerSecurityPolicyProvider({
      generationClearance: {
        getThresholds: () => ({
          trustedAgeMs: 7 * 24 * 60 * 60 * 1000,
          trustedGenerationDays: 2,
          velocityWindowMs: 10 * 60 * 1000,
          velocityThreshold: 30,
        }),
        getSessionExemption: (sessionId) =>
          sessionId.startsWith("test-automation-") ? "automation" : null,
      },
    });
    await createTestUser({ id: owner });
  });

  afterEach(() => {
    resetSecurityPolicyProvider();
  });

  it("requires a new free account or trial, and exempts an active paid tier even at high velocity", async () => {
    expect(await decide()).toEqual({ required: true, reason: "new_account" });
    await db
      .update(user)
      .set({ subscriptionStatus: "trialing", planTier: "pro" })
      .where(eq(user.id, owner));
    expect(await decide()).toEqual({ required: true, reason: "new_account" });
    await tasks(new Date(), 31);
    expect(await decide()).toEqual({ required: true, reason: "high_velocity" });
    await db.update(user).set({ subscriptionStatus: "active" }).where(eq(user.id, owner));
    expect(await decide()).toEqual({ required: false, reason: "paid" });
  });

  it("only counts positive completed orders, subject to velocity", async () => {
    await db.insert(orders).values({
      userId: owner,
      packageId: "fixture",
      amount: 100,
      credits: 50,
      stripeSessionId: "fixture",
    });
    expect((await decide()).required).toBe(true);
    await db.update(orders).set({ status: "completed", amount: 0 }).where(eq(orders.userId, owner));
    expect((await decide()).required).toBe(true);
    await db.update(orders).set({ amount: 100 }).where(eq(orders.userId, owner));
    expect(await decide()).toEqual({ required: false, reason: "purchased" });
    await tasks(new Date(), 31);
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.UTC(2100, 0, 1));
    try {
      expect(await decide()).toEqual({ required: true, reason: "high_velocity" });
    } finally {
      clock.mockRestore();
    }
  });

  it("requires age, verified email and successes on separate UTC days, with velocity taking precedence", async () => {
    await tasks(new Date("2020-02-01T23:59:59Z"), 2);
    await tasks(new Date("2020-02-02T00:00:00Z"), 1, "failed");
    await db
      .update(user)
      .set({ createdAt: sql`statement_timestamp() - interval '7 days'`, emailVerified: true })
      .where(eq(user.id, owner));
    expect((await decide()).reason).toBe("new_account");
    await tasks(new Date("2020-02-02T00:00:00Z"));
    expect(await decide()).toEqual({ required: false, reason: "trusted" });
    await db.update(user).set({ emailVerified: false }).where(eq(user.id, owner));
    expect((await decide()).reason).toBe("new_account");
    await db
      .update(user)
      .set({ emailVerified: true, createdAt: new Date() })
      .where(eq(user.id, owner));
    expect((await decide()).reason).toBe("new_account");
    await db
      .update(user)
      .set({ createdAt: sql`statement_timestamp() - interval '7 days'` })
      .where(eq(user.id, owner));
    await tasks(new Date(), 30, "queued");
    expect((await decide()).reason).toBe("trusted");
    await tasks(new Date(), 1, "queued");
    expect(await decide()).toEqual({ required: true, reason: "high_velocity" });
  });

  it("delegates session exemptions to a registered provider", async () => {
    expect(await requiresGenerationClearance(owner, "test-automation-fixture", "app")).toEqual({
      required: false,
      reason: "automation",
    });
  });
});
