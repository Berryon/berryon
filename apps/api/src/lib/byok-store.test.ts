import { getAvailableVideoModels, IMAGE_MODEL_LIST } from "@repo/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

const mockState: { rows: Array<Record<string, unknown>> | null } = { rows: null };

const dbImportSpy = vi.fn(() => {
  if (mockState.rows === null) {
    throw new Error("Cloud mode must not load or query the database for BYOK overrides");
  }
  return {
    select: () => ({
      from: () => ({
        where: async () => mockState.rows,
      }),
    }),
  };
});

vi.mock("../db", () => ({
  get db() {
    return dbImportSpy();
  },
}));

import { resolveLlmProvider } from "./agent-model/llm-provider";
import { encryptApiKey } from "./byok-crypto";
import { getByokOverridesForUser, getByokSettingsForUser } from "./byok-store";

describe("byok-store cloud-mode isolation", () => {
  const originalSelfHost = process.env.SELF_HOST_MODE;

  afterEach(() => {
    mockState.rows = null;
    dbImportSpy.mockClear();
    vi.unstubAllEnvs();
    if (originalSelfHost === undefined) {
      delete process.env.SELF_HOST_MODE;
    } else {
      process.env.SELF_HOST_MODE = originalSelfHost;
    }
  });

  it("reports model capabilities independently of configured personal keys", async () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    mockState.rows = [];
    const { mediaModelProviders } = await getByokSettingsForUser("no-keys");
    const models = [...IMAGE_MODEL_LIST, ...getAvailableVideoModels()];
    expect(Object.keys(mediaModelProviders).sort()).toEqual(models.map(({ id }) => id).sort());
    expect(mediaModelProviders).toMatchObject({
      "ideogram-4.5": ["fal"],
      "midjourney-v7": ["apimart"],
      "nano-banana-3": ["apimart", "fal"],
      "seedance-2.0": ["apimart", "fal"],
    });
  });

  it("returns undefined without touching user_byok_keys when SELF_HOST_MODE is disabled", async () => {
    process.env.SELF_HOST_MODE = "false";

    const result = await getByokOverridesForUser("cloud-user-1");

    expect(result).toBeUndefined();
    expect(dbImportSpy).not.toHaveBeenCalled();
  });

  it("requires the same unchanged personal key for a pre-upgrade provider ID", async () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    vi.stubEnv("BYOK_ENCRYPTION_KEY", "test-byok-secret-with-at-least-32-chars");
    const original = { provider: "fal", startedAt: new Date(2000) };
    const saved = {
      provider: "fal",
      encryptedKey: encryptApiKey("original", { aad: "desktop-user:fal" }),
      updatedAt: new Date(1000),
    };
    mockState.rows = [saved];
    expect((await getByokOverridesForUser("desktop-user", original))?.falApiKey).toBe("original");
    mockState.rows = [{ ...saved, updatedAt: new Date(3000) }];
    await expect(getByokOverridesForUser("desktop-user", original)).rejects.toThrow(
      "original personal",
    );
    mockState.rows = [];
    await expect(getByokOverridesForUser("desktop-user", original)).rejects.toThrow(
      "original personal",
    );
  });

  it("preserves allowed loopback base URLs and fails closed when local endpoints are disabled", async () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    vi.stubEnv("DESKTOP_MODE", "true");
    vi.stubEnv("ALLOW_LOCAL_BYOK_URLS", "true");
    vi.stubEnv("BYOK_ENCRYPTION_KEY", "test-byok-secret-with-at-least-32-chars");

    const encrypted = encryptApiKey("sk-local-ollama-demo", { aad: "desktop-user:openai" });
    mockState.rows = [
      {
        userId: "desktop-user",
        provider: "openai",
        encryptedKey: encrypted,
        baseUrl: "http://127.0.0.1:11434/v1",
        model: "qwen3-coder",
      },
    ];

    const creds = await getByokOverridesForUser("desktop-user");
    expect(creds?.openaiBaseUrl).toBe("http://127.0.0.1:11434/v1");
    expect(creds?.openaiApiKey).toBe("sk-local-ollama-demo");
    const chosen = resolveLlmProvider({}, creds, { selfHost: true });
    expect(chosen?.baseURL).toBe("http://127.0.0.1:11434/v1");

    vi.stubEnv("ALLOW_LOCAL_BYOK_URLS", "false");
    mockState.rows.push({
      provider: "fal",
      encryptedKey: encryptApiKey("valid-fal", { aad: "desktop-user:fal" }),
    });
    const blocked = await getByokOverridesForUser("desktop-user");
    expect(blocked?.falApiKey).toBe("valid-fal");
    expect(blocked?.openaiApiKey).toBeUndefined();
    expect(() =>
      resolveLlmProvider({ OPENAI_API_KEY: "server" }, blocked, { selfHost: true }),
    ).toThrow("Personal openai base URL is blocked by current security settings");

    const apimartEncrypted = encryptApiKey("sk-local-media-demo", {
      aad: "desktop-user:apimart",
    });
    mockState.rows = [
      {
        userId: "desktop-user",
        provider: "apimart",
        encryptedKey: apimartEncrypted,
        baseUrl: "http://127.0.0.1:18080",
        model: null,
      },
    ];
    vi.stubEnv("APIMART_API_KEY", "server");
    const media = await getByokOverridesForUser("desktop-user");
    expect(media?.apimartApiKey).toBeUndefined();
    expect(media?.blockedProviders?.apimart).toContain("Personal apimart base URL is blocked");
    const { getActiveApimartCredentials, runWithUserMediaByok } = await import(
      "./media-byok-context"
    );
    await runWithUserMediaByok(media, async () =>
      expect(getActiveApimartCredentials().apiKey).toBeUndefined(),
    );
  });
});

it("isolates a key that can no longer be decrypted", async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  vi.stubEnv("BYOK_ENCRYPTION_KEY", "current-key-at-least-32-characters-long");
  const row = { baseUrl: null, model: null, updatedAt: new Date() };
  mockState.rows = [
    { ...row, provider: "openai", encryptedKey: "v1:from-before-the-reset" },
    {
      ...row,
      provider: "fal",
      encryptedKey: encryptApiKey("fal-key", { aad: "user-1:fal" }),
    },
  ];

  const credentials = await getByokOverridesForUser("user-1").finally(() => {
    mockState.rows = null;
    vi.unstubAllEnvs();
  });

  expect(credentials?.falApiKey).toBe("fal-key");
  expect(credentials?.openaiApiKey).toBeUndefined();
  expect(credentials?.blockedProviders).toEqual({
    openai: expect.stringContaining("Re-save it in Settings"),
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
