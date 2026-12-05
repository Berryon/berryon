import { describe, expect, it } from "vitest";
import { createTestUser } from "../test/setup";
import {
  GENERATION_CLEARANCE_TTL_MS,
  getGenerationClearanceExpiry,
  grantGenerationClearance,
} from "./generation-clearance-service";

describe("generation clearance", () => {
  it("is reusable for 15 minutes and bound to the authenticated session", async () => {
    const account = await createTestUser();
    const now = new Date("2026-09-03T00:00:00.000Z");
    const expiresAt = await grantGenerationClearance({
      userId: account.id,
      sessionId: "session-1",
      now,
    });

    expect(expiresAt.getTime()).toBe(now.getTime() + GENERATION_CLEARANCE_TTL_MS);
    await expect(
      getGenerationClearanceExpiry({
        userId: account.id,
        sessionId: "session-1",
        now: new Date(expiresAt.getTime() - 1),
      }),
    ).resolves.toEqual(expiresAt);
    await expect(
      getGenerationClearanceExpiry({
        userId: account.id,
        sessionId: "session-2",
        now,
      }),
    ).resolves.toBeNull();
    await expect(
      getGenerationClearanceExpiry({
        userId: account.id,
        sessionId: "session-1",
        now: expiresAt,
      }),
    ).resolves.toBeNull();
  });
});
