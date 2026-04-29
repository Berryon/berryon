import { DAILY_GRANT_CREDITS } from "@repo/shared";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { creditRecords, user } from "../../db/schema";
import { cleanupDatabase, createTestUser } from "../../test/setup";
import { ensureDailyGranted } from "../credits-service";

describe("ensureDailyGranted", () => {
  beforeEach(async () => {
    await cleanupDatabase();
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function fetchUser(id: string) {
    const [u] = await db.select().from(user).where(eq(user.id, id));
    return u;
  }

  async function fetchRecords(userId: string) {
    return db.select().from(creditRecords).where(eq(creditRecords.userId, userId));
  }

  it("grants DAILY_GRANT_CREDITS on first call", async () => {
    const u = await createTestUser({ timezone: "UTC", dailyBalance: 0, permanentBalance: 0 });
    await db.transaction((tx) => ensureDailyGranted(tx, u.id));

    const updated = await fetchUser(u.id);
    expect(updated.dailyBalance).toBe(DAILY_GRANT_CREDITS);
    expect(updated.credits).toBe(DAILY_GRANT_CREDITS);
    expect(updated.dailyGrantedAt).not.toBeNull();

    const records = await fetchRecords(u.id);
    expect(records).toHaveLength(1);
    expect(records[0].type).toBe("daily_grant");
    expect(records[0].amount).toBe(DAILY_GRANT_CREDITS);
  });

  it("is a no-op when already granted today", async () => {
    const u = await createTestUser({ timezone: "UTC" });
    await db.transaction((tx) => ensureDailyGranted(tx, u.id));
    await db.transaction((tx) => ensureDailyGranted(tx, u.id));

    const records = await fetchRecords(u.id);
    expect(records).toHaveLength(1);
  });

  it("zeroes yesterday and grants today (with daily_expire record)", async () => {
    const u = await createTestUser({
      timezone: "UTC",
      dailyBalance: 50,
      permanentBalance: 20,
      dailyGrantedAt: "2020-01-01", // ancient date, definitely stale
    });

    await db.transaction((tx) => ensureDailyGranted(tx, u.id));

    const updated = await fetchUser(u.id);
    expect(updated.dailyBalance).toBe(DAILY_GRANT_CREDITS);
    expect(updated.permanentBalance).toBe(20);
    expect(updated.credits).toBe(20 + DAILY_GRANT_CREDITS);

    const records = await fetchRecords(u.id);
    const types = records.map((r) => r.type).sort();
    expect(types).toEqual(["daily_expire", "daily_grant"]);
    const expire = records.find((r) => r.type === "daily_expire");
    expect(expire?.amount).toBe(-50);
  });

  it("uses the shared daily grant constant instead of an env override", async () => {
    const originalDailyGrantCredits = process.env.DAILY_GRANT_CREDITS;
    process.env.DAILY_GRANT_CREDITS = "0";
    vi.resetModules();
    const { ensureDailyGranted: ensureDailyGrantedFresh } = await import("../credits-service");

    const u = await createTestUser({
      timezone: "UTC",
      dailyBalance: 40,
      permanentBalance: 10,
      dailyGrantedAt: "2020-01-01",
    });

    await db.transaction((tx) => ensureDailyGrantedFresh(tx, u.id));

    const updated = await fetchUser(u.id);
    expect(updated.dailyBalance).toBe(DAILY_GRANT_CREDITS);
    expect(updated.credits).toBe(10 + DAILY_GRANT_CREDITS);

    const records = await fetchRecords(u.id);
    expect(records.map((r) => r.type).sort()).toEqual(["daily_expire", "daily_grant"]);
    const grant = records.find((r) => r.type === "daily_grant");
    expect(grant?.amount).toBe(DAILY_GRANT_CREDITS);

    if (originalDailyGrantCredits === undefined) {
      Reflect.deleteProperty(process.env, "DAILY_GRANT_CREDITS");
    } else {
      process.env.DAILY_GRANT_CREDITS = originalDailyGrantCredits;
    }
    vi.resetModules();
  });

  it("respects user timezone (Asia/Shanghai vs UTC)", async () => {
    // At 2026-04-22 20:00 UTC, it's already 2026-04-23 in Shanghai but still 04-22 in UTC.
    // Only fake Date — do NOT fake setTimeout/setInterval, which would break the DB connection pool.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-04-22T20:00:00Z"));

    const shanghai = await createTestUser({
      id: "user-sh",
      email: "sh@example.com",
      timezone: "Asia/Shanghai",
      dailyGrantedAt: "2026-04-22",
    });
    const utc = await createTestUser({
      id: "user-utc",
      email: "utc@example.com",
      timezone: "UTC",
      dailyGrantedAt: "2026-04-22",
    });

    await db.transaction((tx) => ensureDailyGranted(tx, shanghai.id));
    await db.transaction((tx) => ensureDailyGranted(tx, utc.id));

    const shNew = await fetchUser(shanghai.id);
    const utcSame = await fetchUser(utc.id);
    expect(shNew.dailyGrantedAt).toBe("2026-04-23"); // crossed
    expect(utcSame.dailyGrantedAt).toBe("2026-04-22"); // unchanged
  });

  it("serializes concurrent calls via FOR UPDATE", async () => {
    const u = await createTestUser({ timezone: "UTC" });
    await Promise.all([
      db.transaction((tx) => ensureDailyGranted(tx, u.id)),
      db.transaction((tx) => ensureDailyGranted(tx, u.id)),
      db.transaction((tx) => ensureDailyGranted(tx, u.id)),
    ]);

    const records = await fetchRecords(u.id);
    const grants = records.filter((r) => r.type === "daily_grant");
    expect(grants).toHaveLength(1);
  });
});
