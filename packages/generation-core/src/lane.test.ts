import { describe, expect, it } from "vitest";
import { calculateBackoffMs, decideProviderLaneLease } from "./lane";
import type { ProviderLaneCandidate, ProviderLaneLease } from "./lane";

const candidate: ProviderLaneCandidate = {
  laneKey: "fal:image",
  taskId: "task-1",
  attemptId: "attempt-1",
  leaseToken: "lease-1",
};

const policy = {
  baseMs: 100,
  maxMs: 1_000,
  jitterRatio: 0,
  seed: "task-1",
};

const lease = (overrides: Partial<ProviderLaneLease> = {}): ProviderLaneLease => ({
  ...candidate,
  expiresAtMs: 2_000,
  ...overrides,
});

describe("provider lane decisions", () => {
  it("acquires a lease when the lane has capacity", () => {
    expect(
      decideProviderLaneLease({
        candidate,
        activeLeases: [],
        laneLimit: 1,
        nowMs: 1_000,
        leaseDurationMs: 500,
        retryAttempt: 0,
        retryPolicy: policy,
      }),
    ).toEqual({
      kind: "acquired",
      lease: { ...candidate, expiresAtMs: 1_500 },
    });
  });

  it("renews the same lease idempotently and ignores expired leases", () => {
    expect(
      decideProviderLaneLease({
        candidate,
        activeLeases: [lease()],
        laneLimit: 1,
        nowMs: 1_000,
        leaseDurationMs: 800,
        retryAttempt: 0,
        retryPolicy: policy,
      }),
    ).toEqual({ kind: "renewed", lease: { ...candidate, expiresAtMs: 1_800 } });

    expect(
      decideProviderLaneLease({
        candidate,
        activeLeases: [lease({ expiresAtMs: 999 })],
        laneLimit: 1,
        nowMs: 1_000,
        leaseDurationMs: 500,
        retryAttempt: 0,
        retryPolicy: policy,
      }).kind,
    ).toBe("acquired");
  });

  it("waits with bounded deterministic backoff when the lane is full", () => {
    const decision = decideProviderLaneLease({
      candidate,
      activeLeases: [lease({ taskId: "task-2", attemptId: "attempt-2", leaseToken: "lease-2" })],
      laneLimit: 1,
      nowMs: 1_000,
      leaseDurationMs: 500,
      retryAttempt: 2,
      retryPolicy: policy,
    });

    expect(decision).toEqual({
      kind: "wait",
      activeLeaseCount: 1,
      backoffMs: 400,
      retryAtMs: 1_400,
    });
    expect(calculateBackoffMs(2, policy)).toBe(400);
    expect(calculateBackoffMs(2, { ...policy, jitterRatio: 0.25 })).toBe(
      calculateBackoffMs(2, { ...policy, jitterRatio: 0.25 }),
    );
    expect(calculateBackoffMs(20, policy)).toBeLessThanOrEqual(policy.maxMs);
  });

  it("rejects a stale owner with a different lease token", () => {
    expect(
      decideProviderLaneLease({
        candidate: { ...candidate, leaseToken: "stale-token" },
        activeLeases: [lease()],
        laneLimit: 1,
        nowMs: 1_000,
        leaseDurationMs: 500,
        retryAttempt: 0,
        retryPolicy: policy,
      }),
    ).toEqual({ kind: "rejected", reason: "lease_token_mismatch" });
  });
});
