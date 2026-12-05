import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../../db";
import { user } from "../../db/schema";
import { createTestUser } from "../../test/setup";
import { updateUserTimezone } from "../user";

describe("updateUserTimezone", () => {
  it("updates timezone on valid IANA name", async () => {
    const u = await createTestUser();

    const result = await updateUserTimezone(u.id, "Asia/Shanghai");

    expect(result.id).toBe(u.id);
    expect(result.timezone).toBe("Asia/Shanghai");

    const [row] = await db.select().from(user).where(eq(user.id, u.id));
    expect(row.timezone).toBe("Asia/Shanghai");
  });

  it("rejects invalid timezone with INVALID_TIMEZONE error", async () => {
    const u = await createTestUser();

    await expect(updateUserTimezone(u.id, "Not/AZone")).rejects.toThrow("INVALID_TIMEZONE");
  });

  it("rejects empty timezone string", async () => {
    const u = await createTestUser();

    // Empty string fails isValidTimezone check
    await expect(updateUserTimezone(u.id, "")).rejects.toThrow("INVALID_TIMEZONE");
  });

  it("throws User not found for non-existent user", async () => {
    await expect(updateUserTimezone("non-existent-id", "UTC")).rejects.toThrow("User not found");
  });

  it("accepts UTC as a valid timezone", async () => {
    const u = await createTestUser({ timezone: "Asia/Shanghai" });

    const result = await updateUserTimezone(u.id, "UTC");
    expect(result.timezone).toBe("UTC");
  });

  it("accepts America/New_York as a valid timezone", async () => {
    const u = await createTestUser();

    const result = await updateUserTimezone(u.id, "America/New_York");
    expect(result.timezone).toBe("America/New_York");
  });
});
