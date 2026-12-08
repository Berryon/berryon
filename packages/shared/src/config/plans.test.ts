import { describe, expect, it } from "vitest";
import { BERRYON_ACCOUNT_LIMITS, isPaidPlanTier, PAID_PLAN_TIERS, PLAN_TIERS } from "./plans";

describe("account limits", () => {
  it("gives every account 8 concurrent generation tasks and 20 GB of storage", () => {
    expect(BERRYON_ACCOUNT_LIMITS).toEqual({
      maxActiveGenerationTasks: 8,
      workspaceStorageLimitBytes: 20 * 1024 ** 3,
    });
  });

  it("keeps the legacy plan vocabulary for existing subscription webhooks", () => {
    expect(PLAN_TIERS).toEqual(["free", "starter", "creator", "pro", "studio"]);
    expect(PAID_PLAN_TIERS).toEqual(["starter", "creator", "pro", "studio"]);
    expect(isPaidPlanTier("pro")).toBe(true);
    expect(isPaidPlanTier("free")).toBe(false);
  });
});
