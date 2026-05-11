import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const originalReplicateApiToken = process.env.REPLICATE_API_TOKEN;

describe("replicate decompose adapter configuration", () => {
  beforeEach(() => {
    vi.resetModules();
    Reflect.deleteProperty(process.env, "REPLICATE_API_TOKEN");
  });

  afterEach(() => {
    vi.resetModules();
    if (originalReplicateApiToken === undefined) {
      Reflect.deleteProperty(process.env, "REPLICATE_API_TOKEN");
      return;
    }
    process.env.REPLICATE_API_TOKEN = originalReplicateApiToken;
  });

  it("detects REPLICATE_API_TOKEN from the runtime environment after import", async () => {
    const adapter = await import("./replicate-decompose-adapter");

    expect(adapter.isReplicateConfigured()).toBe(false);

    process.env.REPLICATE_API_TOKEN = "replicate-runtime-token";

    expect(adapter.isReplicateConfigured()).toBe(true);
  });
});
