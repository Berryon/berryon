import { BYOK_PROVIDER_IDS, type ByokSettingsResponse } from "@repo/shared";
import { describe, expect, it, vi } from "vitest";

vi.mock("../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: { id: "user-1", email: "demo@berryon.ai", name: "Demo" },
    session: { id: "sess-1" },
  }),
}));

vi.mock("../lib/byok-store", () => ({
  getByokSettingsForUser: vi.fn(),
  updateByokSettingsForUser: vi.fn(),
  deleteByokProviderForUser: vi.fn(),
}));

import { createByokRoute } from "./byok";

function makeResponse(overrides: Partial<ByokSettingsResponse> = {}): ByokSettingsResponse {
  return {
    mediaModelProviders: {},
    selfHostMode: true,
    byokEnabled: true,
    storageMode: "s3-compatible",
    providers: BYOK_PROVIDER_IDS.map((provider) => ({
      provider,
      configuredByUser: false,
      configuredByServer: false,
      keyPreview: null,
      baseUrl: null,
      model: null,
    })),
    ...overrides,
  };
}

describe("byok routes", () => {
  const authedSession = {
    user: { id: "user-1", email: "demo@berryon.ai", name: "Demo" },
    session: { id: "sess-1" },
  } as unknown as Awaited<ReturnType<typeof import("../lib/mock-session").getSessionOrMock>>;

  it("rejects unauthenticated requests across GET, PUT, and DELETE", async () => {
    const app = createByokRoute({
      getSession: async () => null,
      store: {
        getSettings: vi.fn(),
        updateSettings: vi.fn(),
        deleteProvider: vi.fn(),
      },
    });

    const getRes = await app.request("/");
    expect(getRes.status).toBe(401);

    const putRes = await app.request("/", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deepseekApiKey: "sk-deepseek-test-fake-00001234" }),
    });
    expect(putRes.status).toBe(401);

    const deleteRes = await app.request("/deepseek", { method: "DELETE" });
    expect(deleteRes.status).toBe(401);
  });

  it("returns masked provider statuses on GET /", async () => {
    const expected = makeResponse({
      providers: BYOK_PROVIDER_IDS.map((provider) => ({
        provider,
        configuredByUser: provider === "deepseek",
        configuredByServer: provider === "fal",
        keyPreview: provider === "deepseek" ? "••••7890" : null,
        baseUrl: provider === "deepseek" ? "https://custom.deepseek.example" : null,
        model: provider === "deepseek" ? "deepseek-reasoner" : null,
      })),
    });

    const getSettings = vi.fn().mockResolvedValue(expected);
    const app = createByokRoute({
      getSession: async () => authedSession,
      isSelfHostMode: () => true,
      store: {
        getSettings,
        updateSettings: vi.fn(),
        deleteProvider: vi.fn(),
      },
    });

    const res = await app.request("/");
    expect(res.status).toBe(200);
    const json = (await res.json()) as { success: boolean; data: ByokSettingsResponse };
    expect(json.success).toBe(true);
    expect(json.data).toEqual(expected);
    expect(JSON.stringify(json)).not.toContain("sk-");
    expect(getSettings).toHaveBeenCalledWith("user-1");
  });

  it("validates payload, blocks SSRF/cloud baseUrl, and delegates self-host PUT / updates", async () => {
    const updated = makeResponse({
      providers: BYOK_PROVIDER_IDS.map((provider) => ({
        provider,
        configuredByUser: provider === "anthropic",
        configuredByServer: false,
        keyPreview: provider === "anthropic" ? "••••abcd" : null,
        baseUrl: provider === "anthropic" ? "https://proxy.example.com" : null,
        model: provider === "anthropic" ? "claude-sonnet-4-6" : null,
      })),
    });

    const updateSettings = vi.fn().mockResolvedValue(updated);
    const selfHostApp = createByokRoute({
      getSession: async () => authedSession,
      isSelfHostMode: () => true,
      store: {
        getSettings: vi.fn(),
        updateSettings,
        deleteProvider: vi.fn(),
      },
    });

    const invalidUrls = [
      "not-a-url",
      "http://proxy.example.com",
      "https://user:pass@proxy.example.com",
      "https://proxy.example.com?token=1",
      "https://proxy.example.com#frag",
      "https://localhost:8080",
      "https://127.0.0.1:8080",
      "https://[::1]:8080",
      "https://169.254.169.254/latest/meta-data",
      "https://10.0.0.1",
      "https://172.16.0.1",
      "https://192.168.1.1",
      "https://100.64.0.1",
      "https://[fe80::1]",
      "https://minio:9000",
      "https://api.internal",
      "https://service.local",
    ];
    for (const badUrl of invalidUrls) {
      const invalidRes = await selfHostApp.request("/", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ anthropicBaseUrl: badUrl }),
      });
      expect(invalidRes.status, badUrl).toBe(400);
    }
    expect(updateSettings).not.toHaveBeenCalled();

    const cloudGetSettings = vi.fn();
    const cloudDeleteProvider = vi.fn();
    const cloudApp = createByokRoute({
      getSession: async () => authedSession,
      isSelfHostMode: () => false,
      store: {
        getSettings: cloudGetSettings,
        updateSettings,
        deleteProvider: cloudDeleteProvider,
      },
    });
    const cloudGetRes = await cloudApp.request("/");
    expect(cloudGetRes.status).toBe(403);

    const cloudKeyOnlyRes = await cloudApp.request("/", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        anthropicApiKey: "sk-ant-test-fake-0000-abcd",
      }),
    });
    expect(cloudKeyOnlyRes.status).toBe(403);

    const cloudBaseUrlRes = await cloudApp.request("/", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        anthropicApiKey: "sk-ant-test-fake-0000-abcd",
        anthropicBaseUrl: "https://proxy.example.com",
      }),
    });
    expect(cloudBaseUrlRes.status).toBe(403);

    const cloudDeleteRes = await cloudApp.request("/openai", { method: "DELETE" });
    expect(cloudDeleteRes.status).toBe(403);

    expect(cloudGetSettings).not.toHaveBeenCalled();
    expect(updateSettings).not.toHaveBeenCalled();
    expect(cloudDeleteProvider).not.toHaveBeenCalled();

    const validRes = await selfHostApp.request("/", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        anthropicApiKey: "sk-ant-test-fake-0000-abcd",
        anthropicBaseUrl: "https://proxy.example.com",
        anthropicModel: "claude-sonnet-4-6",
      }),
    });
    expect(validRes.status).toBe(200);
    const json = (await validRes.json()) as { success: boolean; data: ByokSettingsResponse };
    expect(json.success).toBe(true);
    expect(json.data.providers.find((p) => p.provider === "anthropic")?.keyPreview).toBe(
      "••••abcd",
    );
    expect(updateSettings).toHaveBeenCalledWith("user-1", {
      anthropicApiKey: "sk-ant-test-fake-0000-abcd",
      anthropicBaseUrl: "https://proxy.example.com",
      anthropicModel: "claude-sonnet-4-6",
    });
  });

  it("rejects unknown providers and deletes valid provider on DELETE /:provider", async () => {
    const deleteProvider = vi.fn().mockResolvedValue(makeResponse());
    const app = createByokRoute({
      getSession: async () => authedSession,
      isSelfHostMode: () => true,
      store: {
        getSettings: vi.fn(),
        updateSettings: vi.fn(),
        deleteProvider,
      },
    });

    const invalidRes = await app.request("/unknown-provider", { method: "DELETE" });
    expect(invalidRes.status).toBe(400);
    expect(deleteProvider).not.toHaveBeenCalled();

    const res = await app.request("/openai", { method: "DELETE" });
    expect(res.status).toBe(200);
    expect(deleteProvider).toHaveBeenCalledWith("user-1", "openai");
  });

  it("permits loopback Ollama base URLs only when desktop local BYOK is enabled", async () => {
    const prevDesktop = process.env.DESKTOP_MODE;
    const prevAllow = process.env.ALLOW_LOCAL_BYOK_URLS;
    try {
      const updateSettings = vi.fn().mockResolvedValue(makeResponse({ storageMode: "fs" }));
      const app = createByokRoute({
        getSession: async () => authedSession,
        isSelfHostMode: () => true,
        store: {
          getSettings: vi.fn(),
          updateSettings,
          deleteProvider: vi.fn(),
        },
      });

      delete process.env.DESKTOP_MODE;
      delete process.env.ALLOW_LOCAL_BYOK_URLS;
      const blocked = await app.request("/", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          openaiApiKey: "ollama-local-key",
          openaiBaseUrl: "http://127.0.0.1:11434/v1",
          openaiModel: "qwen3:8b",
        }),
      });
      expect(blocked.status).toBe(400);
      expect(updateSettings).not.toHaveBeenCalled();

      process.env.DESKTOP_MODE = "true";
      process.env.ALLOW_LOCAL_BYOK_URLS = "true";
      const allowed = await app.request("/", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          openaiApiKey: "ollama-local-key",
          openaiBaseUrl: "http://127.0.0.1:11434/v1",
          openaiModel: "qwen3:8b",
        }),
      });
      expect(allowed.status).toBe(200);
      expect(updateSettings).toHaveBeenCalledWith("user-1", {
        openaiApiKey: "ollama-local-key",
        openaiBaseUrl: "http://127.0.0.1:11434/v1",
        openaiModel: "qwen3:8b",
      });

      const privateIpBlocked = await app.request("/", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          openaiBaseUrl: "http://192.168.1.5:11434/v1",
        }),
      });
      expect(privateIpBlocked.status).toBe(400);
    } finally {
      if (prevDesktop === undefined) delete process.env.DESKTOP_MODE;
      else process.env.DESKTOP_MODE = prevDesktop;
      if (prevAllow === undefined) delete process.env.ALLOW_LOCAL_BYOK_URLS;
      else process.env.ALLOW_LOCAL_BYOK_URLS = prevAllow;
    }
  });
});
