import { describe, expect, it } from "vitest";
import {
  parseGenerationCanaryUserIds,
  resolveGenerationExecutionEngine,
} from "./generation-execution-engine";

describe("generation execution engine", () => {
  it("keeps the legacy worker as the explicit default", () => {
    expect(
      resolveGenerationExecutionEngine({
        mode: "legacy_worker",
        userId: "user-1",
      }),
    ).toBe("legacy_worker");
  });

  it("routes every user to Workflows when explicitly enabled", () => {
    expect(
      resolveGenerationExecutionEngine({
        mode: "cloudflare_workflow",
        userId: "user-1",
      }),
    ).toBe("cloudflare_workflow");
  });

  it("routes only allowlisted users in canary mode", () => {
    const canaryUserIds = parseGenerationCanaryUserIds(" user-1, user-2 ,,");

    expect(
      resolveGenerationExecutionEngine({
        mode: "canary",
        userId: "user-2",
        canaryUserIds,
      }),
    ).toBe("cloudflare_workflow");
    expect(
      resolveGenerationExecutionEngine({
        mode: "canary",
        userId: "user-3",
        canaryUserIds,
      }),
    ).toBe("legacy_worker");
  });
});
