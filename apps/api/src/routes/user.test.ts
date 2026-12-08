import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../db";
import { balanceLedger, projects, session, user } from "../db/schema";
import { addBalance } from "../lib/balance-service";
import { createTestProject, createTestSession, createTestUser } from "../test/setup";
import { deleteUser } from "./user";

describe("deleteUser", () => {
  it("should delete user and all associated data", async () => {
    const testUser = await createTestUser({ balanceMicroUsd: 1_000_000 });
    await createTestSession(testUser.id);
    await createTestProject(testUser.id);
    await addBalance({ userId: testUser.id, amountMicroUsd: 500_000, type: "signup_bonus" });

    await deleteUser(testUser.id);

    // Verify user is gone
    const [found] = await db.select().from(user).where(eq(user.id, testUser.id));
    expect(found).toBeUndefined();

    // Verify cascade: sessions, projects, ledger entries all gone
    const sessions = await db.select().from(session).where(eq(session.userId, testUser.id));
    expect(sessions).toHaveLength(0);

    const projectList = await db.select().from(projects).where(eq(projects.userId, testUser.id));
    expect(projectList).toHaveLength(0);

    const records = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, testUser.id));
    expect(records).toHaveLength(0);
  });

  it("should throw for non-existent user", async () => {
    await expect(deleteUser("non-existent")).rejects.toThrow("User not found");
  });
});
