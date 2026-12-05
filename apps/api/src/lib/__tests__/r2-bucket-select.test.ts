import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolveR2Bucket } from "../r2";

const originalEnv = { ...process.env };

beforeEach(() => {
  process.env.R2_BUCKET = "berryon-images";
  process.env.GENERATION_MEDIA_R2_BUCKET = "berryon-medias";
  process.env.AGENT_LOG_R2_BUCKET = "berryon-agent-logs";
});

afterEach(() => {
  process.env = { ...originalEnv };
});

describe("resolveR2Bucket", () => {
  it("routes Workflow generation results to the generation media bucket", () => {
    expect(resolveR2Bucket("generation-results/task/attempt/0")).toBe("berryon-medias");
  });

  it("defaults generation results to the consolidated bucket when no override is set", () => {
    delete process.env.GENERATION_MEDIA_R2_BUCKET;
    delete process.env.R2_BUCKET;
    expect(resolveR2Bucket("generation-results/task/attempt/0")).toBe("berryon-images");
  });

  it("defaults other media keys to the consolidated bucket when R2_BUCKET is unset", () => {
    delete process.env.R2_BUCKET;
    expect(resolveR2Bucket("assets/abc.png")).toBe("berryon-images");
  });

  it("routes agent-logs keys to the dedicated agent-log bucket", () => {
    expect(resolveR2Bucket("agent-logs/dev/run.json")).toBe("berryon-agent-logs");
  });

  it("falls back to the default bucket when AGENT_LOG_R2_BUCKET is unset", () => {
    process.env.AGENT_LOG_R2_BUCKET = undefined;
    expect(resolveR2Bucket("agent-logs/dev/run.json")).toBe("berryon-images");
  });

  it("keeps other keys on the default bucket", () => {
    expect(resolveR2Bucket("assets/abc.png")).toBe("berryon-images");
  });
});
