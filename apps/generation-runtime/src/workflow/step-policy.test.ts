import { describe, expect, it } from "vitest";
import {
  IDEMPOTENT_DATABASE_WRITE,
  IDEMPOTENT_EXTERNAL_WRITE,
  NO_RETRY_SIDE_EFFECT,
  RETRY_SAFE_DATABASE_READ,
  RETRY_SAFE_PROVIDER_READ,
} from "./step-policy";

describe("workflow step policies", () => {
  it("uses only step configs accepted by Cloudflare Workflows", () => {
    const policies = [
      NO_RETRY_SIDE_EFFECT,
      RETRY_SAFE_PROVIDER_READ,
      RETRY_SAFE_DATABASE_READ,
      IDEMPOTENT_DATABASE_WRITE,
      IDEMPOTENT_EXTERNAL_WRITE,
    ];

    for (const policy of policies) {
      expect(typeof policy.retries.limit).toBe("number");
      expect(policy.retries.limit).toBeGreaterThanOrEqual(1);
      expect(policy.retries.delay).toEqual(expect.any(String));
      expect(policy.retries.backoff).toMatch(/^(constant|linear|exponential)$/);
    }
  });

  it("never auto-retries provider submission", () => {
    expect(NO_RETRY_SIDE_EFFECT.retries.limit).toBe(1);
  });
});
