import { describe, expect, it } from "vitest";
import {
  constrainGenerationExecutionEngineToMigratedCapabilities,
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

  it("keeps non-migrated capabilities on the legacy engine during canary", () => {
    expect(
      constrainGenerationExecutionEngineToMigratedCapabilities({
        engine: "cloudflare_workflow",
        taskType: "image_generate",
        providerModel: "nano-banana-2",
      }),
    ).toBe("cloudflare_workflow");
    for (const input of [
      {
        engine: "cloudflare_workflow" as const,
        taskType: "video_generate",
        providerModel: "kling-v3-pro",
      },
      {
        engine: "cloudflare_workflow" as const,
        taskType: "image_generate",
        providerModel: "gpt-image-2",
      },
      {
        engine: "cloudflare_workflow" as const,
        taskType: "image_generate",
        providerModel: "nano-banana-2",
        referenceImages: ["https://img.berryon.art/reference.png"],
      },
    ]) {
      expect(constrainGenerationExecutionEngineToMigratedCapabilities(input)).toBe("legacy_worker");
    }
  });
});
