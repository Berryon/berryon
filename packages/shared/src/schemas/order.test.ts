import { describe, expect, it } from "vitest";
import { createCheckoutSchema } from "./order";

describe("top-up checkout schema", () => {
  it("accepts whole-cent amounts between $5 and $5,000", () => {
    for (const amountUsd of [5, 5.5, 10, 10.5, 25, 5000]) {
      expect(createCheckoutSchema.safeParse({ amountUsd }).success).toBe(true);
    }
  });

  it("rejects amounts below the minimum, above the maximum, or with fractions of a cent", () => {
    for (const amountUsd of [4.99, 0, -10, 5.001, 5000.01]) {
      expect(createCheckoutSchema.safeParse({ amountUsd }).success).toBe(false);
    }
    expect(createCheckoutSchema.safeParse({ packageId: "starter" }).success).toBe(false);
  });
});
