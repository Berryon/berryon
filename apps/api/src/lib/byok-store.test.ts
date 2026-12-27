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
import { getByokOverridesForUser } from "./byok-store";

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

  it("returns undefined without touching user_byok_keys when SELF_HOST_MODE is disabled", async () => {
    process.env.SELF_HOST_MODE = "false";

    const result = await getByokOverridesForUser("cloud-user-1");

    expect(result).toBeUndefined();
    expect(dbImportSpy).not.toHaveBeenCalled();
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
    await expect(getByokOverridesForUser("desktop-user")).rejects.toThrow(
      "Personal openai base URL is blocked by current security settings",
    );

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
    await expect(getByokOverridesForUser("desktop-user")).rejects.toThrow(
      "Personal apimart base URL is blocked by current security settings",
    );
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
