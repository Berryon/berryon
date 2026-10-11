import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { creditRecords, generationTasks, rewardEvents, user } from "../../db/schema";
import { createTestUser } from "../../test/setup";

const { reserveCredits, refundCredits, settleReservation, spendCreditsDirect } = await import(
  "../credits-service"
);

async function insertTask(userId: string, opts?: { createdAt?: Date }): Promise<string> {
  const taskId = randomUUID();
  const projectId = randomUUID();
  await db.execute(/* sql */ `
    INSERT INTO projects (id, user_id, name, canvas_data, created_at, updated_at)
    VALUES ('${projectId}', '${userId}', 'p', '[]'::jsonb, NOW(), NOW())
  `);
  await db.execute(/* sql */ `
    INSERT INTO generation_tasks (id, project_id, user_id, type, status, request_payload,
                                  provider, provider_model, created_at, updated_at)
    VALUES ('${taskId}', '${projectId}', '${userId}', 'image_generate', 'queued',
            '{}'::jsonb, 'fal', 'fal/nano-banana',
            ${opts?.createdAt ? `'${opts.createdAt.toISOString()}'` : "NOW()"},
            NOW())
  `);
  return taskId;
}

async function fetchUser(id: string) {
  const [u] = await db.select().from(user).where(eq(user.id, id));
  return u;
}

async function fetchTask(id: string) {
  const [t] = await db.select().from(generationTasks).where(eq(generationTasks.id, id));
  return t;
}

describe("reserveCredits", () => {
  it("does not replenish daily credits during reserve, direct spend, or refund", async () => {
    const account = await createTestUser({ permanentBalance: 20 });
    const taskId = await insertTask(account.id);
    const reserved = await reserveCredits({
      userId: account.id,
      amount: 10,
      type: "generation",
      taskId,
    });
    expect(reserved).toMatchObject({ fromDaily: 0, fromPermanent: 10, balanceAfter: 10 });
    const spent = await spendCreditsDirect({ userId: account.id, amount: 5, type: "inpaint" });
    expect(spent).toMatchObject({ fromDaily: 0, fromPermanent: 5, balanceAfter: 5 });
    await expect(
      spendCreditsDirect({ userId: account.id, amount: 6, type: "inpaint" }),
    ).rejects.toThrow("Insufficient credits");
    await refundCredits({ taskId, refundType: "generation_refund" });
    expect(await fetchUser(account.id)).toMatchObject({
      dailyBalance: 0,
      permanentBalance: 15,
      credits: 15,
    });
    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));
    expect(records.map((record) => record.type).sort()).toEqual([
      "generation",
      "generation_refund",
      "inpaint",
    ]);
  });
  beforeEach(async () => {
    vi.useRealTimers();
  });

  it("prefers daily pool first", async () => {
    const u = await createTestUser({
      timezone: "UTC",
      dailyBalance: 100,
      permanentBalance: 50,
      dailyGrantedAt: new Date().toISOString().slice(0, 10),
    });
    const taskId = await insertTask(u.id);

    const res = await reserveCredits({
      userId: u.id,
      amount: 30,
      type: "generation",
      taskId,
    });

    expect(res.fromDaily).toBe(30);
    expect(res.fromPermanent).toBe(0);
    const u2 = await fetchUser(u.id);
    expect(u2.dailyBalance).toBe(70);
    expect(u2.permanentBalance).toBe(50);
    expect(u2.credits).toBe(120);

    const t2 = await fetchTask(taskId);
    expect(t2.creditsFromDaily).toBe(30);
    expect(t2.creditsFromPermanent).toBe(0);
    expect(t2.creditsReservationStatus).toBe("reserved");
  });

  it("spills into permanent pool when daily insufficient", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const u = await createTestUser({
      timezone: "UTC",
      dailyBalance: 20,
      permanentBalance: 50,
      dailyGrantedAt: today,
    });
    const taskId = await insertTask(u.id);

    const res = await reserveCredits({
      userId: u.id,
      amount: 30,
      type: "generation",
      taskId,
    });

    expect(res.fromDaily).toBe(20);
    expect(res.fromPermanent).toBe(10);
    const u2 = await fetchUser(u.id);
    expect(u2.dailyBalance).toBe(0);
    expect(u2.permanentBalance).toBe(40);
  });

  it("throws when total insufficient", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const u = await createTestUser({
      timezone: "UTC",
      dailyBalance: 10,
      permanentBalance: 5,
      dailyGrantedAt: today,
    });
    const taskId = await insertTask(u.id);

    await expect(
      reserveCredits({ userId: u.id, amount: 30, type: "generation", taskId }),
    ).rejects.toThrow(/Insufficient/);
  });

  it("writes metadata with fromDaily/fromPermanent/taskId", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const u = await createTestUser({
      timezone: "UTC",
      dailyBalance: 100,
      permanentBalance: 0,
      dailyGrantedAt: today,
    });
    const taskId = await insertTask(u.id);
    await reserveCredits({ userId: u.id, amount: 25, type: "generation", taskId });

    const records = await db.select().from(creditRecords).where(eq(creditRecords.userId, u.id));
    const reserveRec = records.find((r) => r.type === "generation");
    expect(reserveRec).toBeDefined();
    expect((reserveRec?.metadata as Record<string, unknown>)?.fromDaily).toBe(25);
    expect((reserveRec?.metadata as Record<string, unknown>)?.fromPermanent).toBe(0);
    expect((reserveRec?.metadata as Record<string, unknown>)?.taskId).toBe(taskId);
  });
});

describe("refundCredits", () => {
  beforeEach(async () => {
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("refunds same-day back to both pools", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const u = await createTestUser({
      timezone: "UTC",
      dailyBalance: 100,
      permanentBalance: 100,
      dailyGrantedAt: today,
    });
    const taskId = await insertTask(u.id);
    await reserveCredits({ userId: u.id, amount: 120, type: "generation", taskId });

    const result = await refundCredits({
      taskId,
      refundType: "generation_refund",
      refundReason: "test",
    });
    expect(result?.refundDaily).toBe(100);
    expect(result?.refundPermanent).toBe(20);

    const u2 = await fetchUser(u.id);
    expect(u2.dailyBalance).toBe(100);
    expect(u2.permanentBalance).toBe(100);
    expect(u2.credits).toBe(200);

    const t2 = await fetchTask(taskId);
    expect(t2.creditsReservationStatus).toBe("refunded");
  });

  it("redirects daily portion to permanent on cross-day refund", async () => {
    // Create task "yesterday", refund "today".
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-04-22T12:00:00Z"));

    const u = await createTestUser({
      timezone: "UTC",
      dailyBalance: 100,
      permanentBalance: 0,
      dailyGrantedAt: "2026-04-22",
    });
    await db.insert(rewardEvents).values({
      userId: u.id,
      type: "signup_bonus",
      status: "granted",
    });
    const taskId = await insertTask(u.id, { createdAt: new Date("2026-04-22T23:30:00Z") });
    await reserveCredits({ userId: u.id, amount: 50, type: "generation", taskId });

    // Advance clock to next UTC day. ensureDailyGranted inside refundCredits will zero
    // the stale historical daily balance without creating a new grant.
    vi.setSystemTime(new Date("2026-04-23T01:00:00Z"));

    const result = await refundCredits({
      taskId,
      refundType: "generation_refund",
    });

    expect(result?.crossedDay).toBe(true);
    expect(result?.refundDaily).toBe(0);
    expect(result?.refundPermanent).toBe(50);

    const u2 = await fetchUser(u.id);
    expect(u2.dailyBalance).toBe(0);
    expect(u2.permanentBalance).toBe(50); // yesterday's 50 daily got redirected
    expect(u2.credits).toBe(50);
    const records = await db.select().from(creditRecords).where(eq(creditRecords.userId, u.id));
    expect(records.filter((record) => record.type === "daily_grant")).toHaveLength(0);
  });

  it("is idempotent — second refund is no-op", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const u = await createTestUser({
      timezone: "UTC",
      dailyBalance: 100,
      permanentBalance: 0,
      dailyGrantedAt: today,
    });
    const taskId = await insertTask(u.id);
    await reserveCredits({ userId: u.id, amount: 30, type: "generation", taskId });

    const first = await refundCredits({ taskId, refundType: "generation_refund" });
    const second = await refundCredits({ taskId, refundType: "generation_refund" });

    expect(first).not.toBeNull();
    expect(second).toBeNull();
  });
});

describe("settleReservation", () => {
  beforeEach(async () => {
    vi.useRealTimers();
  });

  it("consumes the actual amount and returns the unused reservation with a clear reason", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const u = await createTestUser({
      timezone: "UTC",
      dailyBalance: 50,
      permanentBalance: 100,
      dailyGrantedAt: today,
    });
    const taskId = await insertTask(u.id);
    await reserveCredits({ userId: u.id, amount: 78, type: "decompose", taskId });

    await expect(
      settleReservation({
        taskId,
        actualAmount: 42,
        refundType: "decompose_refund",
        metadata: { actualLayerCount: 9 },
      }),
    ).resolves.toEqual({ actualAmount: 42, refundedAmount: 36 });

    const settledUser = await fetchUser(u.id);
    expect(settledUser.credits).toBe(108);
    expect(settledUser.dailyBalance).toBe(8);
    expect(settledUser.permanentBalance).toBe(100);

    const task = await fetchTask(taskId);
    expect(task.creditsReserved).toBe(42);
    expect(task.creditsReservationStatus).toBe("consumed");

    const records = await db.select().from(creditRecords).where(eq(creditRecords.userId, u.id));
    const returned = records.find((record) => record.type === "decompose_refund");
    expect(returned?.amount).toBe(36);
    expect(returned?.metadata).toMatchObject({
      actualLayerCount: 9,
      reservedAmount: 78,
      actualAmount: 42,
      refundedAmount: 36,
      refundReason: "unused_layer_reservation",
    });
  });
});
