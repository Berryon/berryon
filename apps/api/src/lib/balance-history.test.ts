import { describe, expect, it } from "vitest";
import { db } from "../db";
import { balanceLedger, creditRecords } from "../db/schema";
import { createTestUser } from "../test/setup";
import { getBalanceHistory } from "./balance-history";

describe("balance history", () => {
  it("merges ledger entries with legacy credit records converted at $0.01, newest first", async () => {
    const account = await createTestUser({ balanceMicroUsd: 0 });
    const at = (minutes: number) => new Date(Date.UTC(2026, 11, 1, 0, minutes));
    await db.insert(creditRecords).values([
      {
        userId: account.id,
        type: "purchase",
        amount: 1000,
        balanceBefore: 0,
        balanceAfter: 1000,
        createdAt: at(0),
      },
      {
        userId: account.id,
        type: "daily_grant",
        amount: 10,
        balanceBefore: 1000,
        balanceAfter: 1010,
        createdAt: at(1),
      },
      {
        userId: account.id,
        type: "generation",
        amount: -2,
        balanceBefore: 1010,
        balanceAfter: 1008,
        metadata: { projectId: "p1" },
        createdAt: at(2),
      },
    ]);
    await db.insert(balanceLedger).values([
      {
        userId: account.id,
        type: "credit_conversion",
        amountMicroUsd: 10_080_000,
        balanceBeforeMicroUsd: 0,
        balanceAfterMicroUsd: 10_080_000,
        createdAt: at(3),
      },
      {
        userId: account.id,
        type: "generation",
        amountMicroUsd: -17_500,
        balanceBeforeMicroUsd: 10_080_000,
        balanceAfterMicroUsd: 10_062_500,
        createdAt: at(4),
      },
    ]);

    const { entries, total } = await getBalanceHistory(account.id, 1, 10);

    // daily_grant / daily_expire churn stays hidden.
    expect(total).toBe(4);
    expect(entries.map((entry) => [entry.source, entry.type, entry.amountMicroUsd])).toEqual([
      ["ledger", "generation", -17_500],
      ["ledger", "credit_conversion", 10_080_000],
      ["legacy_credits", "generation", -20_000],
      ["legacy_credits", "purchase", 10_000_000],
    ]);
    expect(entries[2]).toMatchObject({
      balanceAfterMicroUsd: 10_080_000,
      metadata: { projectId: "p1" },
      createdAt: at(2).toISOString(),
    });

    const secondPage = await getBalanceHistory(account.id, 2, 3);
    expect(secondPage.total).toBe(4);
    expect(secondPage.entries.map((entry) => entry.type)).toEqual(["purchase"]);
  });

  it("only returns the requested user's history", async () => {
    const owner = await createTestUser({ balanceMicroUsd: 0 });
    const other = await createTestUser({ balanceMicroUsd: 0 });
    await db.insert(balanceLedger).values({
      userId: other.id,
      type: "manual_grant",
      amountMicroUsd: 1_000_000,
      balanceBeforeMicroUsd: 0,
      balanceAfterMicroUsd: 1_000_000,
    });
    expect(await getBalanceHistory(owner.id, 1, 10)).toEqual({ entries: [], total: 0 });
  });
});
