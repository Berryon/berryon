import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { creditRecords, rewardEvents, user } from "../../db/schema";
import { createTestUser } from "../../test/setup";
import { ensureDailyGranted } from "../credits-service";

describe("ensureDailyGranted with daily grants disabled", () => {
  afterEach(() => vi.useRealTimers());

  async function fetchUser(id: string) {
    const [account] = await db.select().from(user).where(eq(user.id, id));
    return account;
  }

  async function fetchRecords(userId: string) {
    return db.select().from(creditRecords).where(eq(creditRecords.userId, userId));
  }

  it.each([null, "pending", "blocked", "granted"] as const)(
    "does not grant credits or update an empty daily pool for signup status %s",
    async (status) => {
      const account = await createTestUser({ permanentBalance: 200, dailyBalance: 0 });
      if (status) {
        await db.insert(rewardEvents).values({ userId: account.id, type: "signup_bonus", status });
      }
      const before = await fetchUser(account.id);
      await db.transaction((tx) => ensureDailyGranted(tx, account.id));
      await db.transaction((tx) => ensureDailyGranted(tx, account.id));

      expect(await fetchUser(account.id)).toEqual(before);
      expect(await fetchRecords(account.id)).toEqual([]);
    },
  );

  it("expires historical daily credits without reducing permanent or subscription pools", async () => {
    const account = await createTestUser({
      dailyBalance: 50,
      permanentBalance: 200,
      subscriptionBalance: 1000,
      dailyGrantedAt: "2020-01-01",
    });
    await db.transaction((tx) => ensureDailyGranted(tx, account.id));

    expect(await fetchUser(account.id)).toMatchObject({
      dailyBalance: 0,
      permanentBalance: 200,
      subscriptionBalance: 1000,
      credits: 1200,
    });
    const records = await fetchRecords(account.id);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      type: "daily_expire",
      amount: -50,
      balanceBefore: 1250,
      balanceAfter: 1200,
    });
  });

  it("expires historical daily balances at local midnight", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-04-22T20:00:00Z"));
    for (const timezone of ["Asia/Shanghai", "UTC"]) {
      const account = await createTestUser({
        timezone,
        dailyBalance: 50,
        permanentBalance: 20,
        dailyGrantedAt: "2026-04-22",
      });
      await db.transaction((tx) => ensureDailyGranted(tx, account.id));

      const crossedDay = timezone === "Asia/Shanghai";
      expect(await fetchUser(account.id)).toMatchObject({
        dailyBalance: crossedDay ? 0 : 50,
        credits: crossedDay ? 20 : 70,
        dailyGrantedAt: crossedDay ? "2026-04-23" : "2026-04-22",
      });
      expect(await fetchRecords(account.id)).toHaveLength(crossedDay ? 1 : 0);
    }
  });

  it("serializes concurrent expiry without granting or expiring twice", async () => {
    const account = await createTestUser({
      dailyBalance: 50,
      permanentBalance: 200,
      dailyGrantedAt: "2020-01-01",
    });
    await Promise.all([
      db.transaction((tx) => ensureDailyGranted(tx, account.id)),
      db.transaction((tx) => ensureDailyGranted(tx, account.id)),
      db.transaction((tx) => ensureDailyGranted(tx, account.id)),
    ]);

    const records = await fetchRecords(account.id);
    expect(records).toHaveLength(1);
    expect(records[0].type).toBe("daily_expire");
    expect(await fetchUser(account.id)).toMatchObject({ dailyBalance: 0, credits: 200 });
  });
});
