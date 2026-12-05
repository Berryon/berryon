import { describe, expect, it } from "vitest";
import {
  PROVIDER_LANE_CONFIG_VERSION,
  PROVIDER_LANES,
  resolveProviderLane,
} from "./provider-lanes";

describe("provider lane policy", () => {
  it("version-controls explicit provider/model lanes", () => {
    expect(PROVIDER_LANE_CONFIG_VERSION).toBe(5);
    expect(PROVIDER_LANES.length).toBeGreaterThan(10);
    expect(resolveProviderLane("fal", "nano-banana-2")).toMatchObject({
      laneKey: "fal",
      providerEndpoint: "fal-ai/nano-banana-2",
      maxActiveAttempts: 10,
      leaseDurationMs: 120_000,
      providerDeadlineMs: 600_000,
    });
  });

  it("groups migrated image capabilities while rejecting unknown identities", () => {
    expect(resolveProviderLane("apimart", "nano-banana-2")).toMatchObject({
      laneKey: "apimart",
      providerEndpoint: "v1/images/generations",
      maxActiveAttempts: 500,
    });
    expect(resolveProviderLane("apimart", "seedream-5-pro")).toMatchObject({
      laneKey: "apimart",
      providerEndpoint: "v1/images/generations",
      maxActiveAttempts: 500,
      providerDeadlineMs: 600_000,
    });
    expect(resolveProviderLane("apimart", "midjourney-v8.2")).toMatchObject({
      laneKey: "apimart",
      providerEndpoint: "v1/midjourney/generations",
      maxActiveAttempts: 500,
    });
    expect(resolveProviderLane("fal", "seedream-4.5")).toMatchObject({
      laneKey: "fal",
      providerEndpoint: "fal-ai/bytedance/seedream/v4.5/text-to-image",
    });
    expect(resolveProviderLane("fal", "fal-ai/seedvr/upscale/image")).toMatchObject({
      laneKey: "fal",
    });
    expect(resolveProviderLane("fal", "fal-ai/flux-2-pro/outpaint")).toMatchObject({
      laneKey: "fal",
      providerDeadlineMs: 600_000,
    });
    expect(
      new Set(
        PROVIDER_LANES.filter(({ provider }) => provider === "fal").map(({ laneKey }) => laneKey),
      ),
    ).toEqual(new Set(["fal"]));
    expect(
      new Set(
        PROVIDER_LANES.filter(({ provider }) => provider === "apimart").map(
          ({ laneKey }) => laneKey,
        ),
      ),
    ).toEqual(new Set(["apimart"]));
    expect(resolveProviderLane("apimart", "magi-2")).toMatchObject({
      laneKey: "apimart",
      providerEndpoint: "v1/videos/generations",
      leaseDurationMs: 120_000,
      providerDeadlineMs: 1_200_000,
    });
    expect(() => resolveProviderLane("apimart", "unknown")).toThrow("unsupported_provider_lane");
  });
});
