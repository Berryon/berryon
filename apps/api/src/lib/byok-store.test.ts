import { afterEach, describe, expect, it, vi } from "vitest";

const dbImportSpy = vi.fn(() => {
  throw new Error("Cloud mode must not load or query the database for BYOK overrides");
});

vi.mock("../db", () => ({
  get db() {
    return dbImportSpy();
  },
}));

import { getByokOverridesForUser } from "./byok-store";

describe("byok-store cloud-mode isolation", () => {
  const originalSelfHost = process.env.SELF_HOST_MODE;

  afterEach(() => {
    dbImportSpy.mockClear();
    if (originalSelfHost === undefined) {
      delete process.env.SELF_HOST_MODE;
    } else {
      process.env.SELF_HOST_MODE = originalSelfHost;
    }
  });

  it("returns undefined without touching user_byok_keys when SELF_HOST_MODE is disabled", async () => {
    process.env.SELF_HOST_MODE = "false";

    const result = await getByokOverridesForUser("cloud-user-1");

    expect(result).toBeUndefined();
    expect(dbImportSpy).not.toHaveBeenCalled();
  });
});

it("fails closed on a self-host lookup failure", async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  try {
    await expect(getByokOverridesForUser("self-host")).rejects.toThrow(
      "Could not load personal API keys",
    );
  } finally {
    vi.unstubAllEnvs();
  }
});

it("does not send a personal APIMart key to the server proxy or inherit a previous context", async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  vi.stubEnv("APIMART_BASE_URL", "https://proxy.example");
  try {
    const { getActiveApimartCredentials, runWithUserMediaByok } = await import(
      "./media-byok-context"
    );
    await runWithUserMediaByok({ apimartApiKey: "personal" }, async () => {
      expect(getActiveApimartCredentials()).toEqual({
        apiKey: "personal",
        baseUrl: "https://api.apimart.ai",
      });
      await runWithUserMediaByok(undefined, async () => {
        expect(getActiveApimartCredentials().baseUrl).toBe("https://proxy.example");
      });
    });
  } finally {
    vi.unstubAllEnvs();
  }
});
