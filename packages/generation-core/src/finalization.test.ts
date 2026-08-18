import { describe, expect, it } from "vitest";
import { decideTaskFinalization, splitCreditsAcrossOutputs } from "./finalization";

describe("generation finalization decisions", () => {
  it("lets a committed cancellation request win the success race", () => {
    expect(
      decideTaskFinalization({
        task: {
          status: "running",
          stateVersion: 4,
          cancellationRequestedAt: "2026-08-18T00:00:00.000Z",
        },
        expectedStateVersion: 3,
        outcome: "succeeded",
      }),
    ).toEqual({ kind: "apply", status: "cancelled", nextStateVersion: 5 });
  });

  it("rejects a stale writer and preserves terminal state", () => {
    expect(
      decideTaskFinalization({
        task: { status: "running", stateVersion: 3, cancellationRequestedAt: null },
        expectedStateVersion: 2,
        outcome: "failed",
      }),
    ).toEqual({ kind: "rejected", reason: "stale_state_version" });
    expect(
      decideTaskFinalization({
        task: { status: "succeeded", stateVersion: 5, cancellationRequestedAt: null },
        expectedStateVersion: 4,
        outcome: "failed",
      }),
    ).toEqual({ kind: "already_terminal", status: "succeeded" });
  });

  it("splits reserved credits deterministically across outputs", () => {
    expect(splitCreditsAcrossOutputs(10, 3)).toEqual([4, 3, 3]);
    expect(splitCreditsAcrossOutputs(0, 2)).toEqual([0, 0]);
  });
});
