import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: { id: "user-1", email: "demo@berryon.ai", name: "Demo" },
    session: { id: "sess-1" },
  }),
}));

vi.mock("../ai-images/helpers", () => ({
  verifyProjectAccess: vi.fn().mockResolvedValue({ error: null }),
}));

import { env } from "../../env";
import { appLogger } from "../../lib/logger";
import { createFlowAiRoute } from "./flow-ai";
import {
  assertSafeCustomBaseUrl,
  createDefaultFlowAiExecutor,
  FLOW_PLAN_TOOL_SCHEMA,
  FlowLlmAuthError,
  FlowLlmInvalidBaseUrlError,
  FlowLlmNotConfiguredError,
  resolveFlowLlmTransport,
} from "./flow-ai-llm";

describe("flow-ai routes", () => {
  const authedSession = {
    user: { id: "user-1", email: "demo@berryon.ai", name: "Demo" },
    session: { id: "sess-1" },
  } as unknown as Awaited<ReturnType<typeof import("../../lib/mock-session").getSessionOrMock>>;

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("rejects unauthenticated requests to /text and /plan", async () => {
    const app = createFlowAiRoute({
      getSession: async () => null,
      verifyAccess: async () => ({ error: null }),
    });

    const textRes = await app.request("/text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: "proj-1", instruction: "Write a shot brief" }),
    });
    expect(textRes.status).toBe(401);

    const planRes = await app.request("/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: "proj-1", message: "Build a 3-shot workflow" }),
    });
    expect(planRes.status).toBe(401);
  });

  it("returns generated text and storyboard shots from /text", async () => {
    const generateText = vi.fn().mockResolvedValue({
      text: "Shot 1: Close-up studio bottle on wet basalt.\nShot 2: Slow dolly pullback.",
      shots: [
        {
          title: "Shot 1 · Hero Packshot",
          prompt: "Close-up studio bottle on wet basalt, crisp rim lighting",
          mediaType: "image" as const,
        },
        {
          title: "Shot 2 · Reveal Motion",
          prompt: "Slow dolly pullback from the bottle with mist drifting across stone",
          mediaType: "video" as const,
        },
      ],
    });
    const app = createFlowAiRoute({
      getSession: async () => authedSession,
      verifyAccess: async () => ({ error: null }),
      executor: { generateText, planGraph: vi.fn() },
    });

    const res = await app.request("/text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: "proj-1",
        instruction: "Break into 2 shots",
        mode: "storyboard",
        upstreamTexts: ["Minimalist amber skincare serum bottle"],
        shotCount: 2,
      }),
    });

    expect(res.status).toBe(200);
    const json = (await res.json()) as { success: boolean; data: { shots: unknown[] } };
    expect(json.success).toBe(true);
    expect(json.data.shots).toHaveLength(2);
    expect(generateText).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: "proj-1",
        mode: "storyboard",
        upstreamTexts: ["Minimalist amber skincare serum bottle"],
      }),
      undefined,
    );
  });

  it("returns typed graph operations with image-to-video reference edges from /plan", async () => {
    const planGraph = vi.fn().mockResolvedValue({
      reply: "Created a brief, hero keyframe, and 4s video shot connected by image reference.",
      operations: [
        {
          type: "add_node" as const,
          refId: "brief",
          nodeType: "text" as const,
          title: "Creative Brief",
          text: "Noir ceramic espresso cup on brushed steel counter",
          column: 0,
          row: 0,
        },
        {
          type: "add_node" as const,
          refId: "hero_img",
          nodeType: "image" as const,
          title: "Hero Keyframe",
          prompt: "Macro commercial photo of noir ceramic espresso cup on brushed steel",
          column: 1,
          row: 0,
        },
        {
          type: "add_node" as const,
          refId: "hero_vid",
          nodeType: "video" as const,
          title: "Hero Motion",
          prompt: "Slow dolly-in across noir ceramic espresso cup as steam rises",
          column: 2,
          row: 0,
        },
        {
          type: "connect" as const,
          source: "hero_img",
          target: "hero_vid",
        },
      ],
    });

    const app = createFlowAiRoute({
      getSession: async () => authedSession,
      verifyAccess: async () => ({ error: null }),
      executor: { generateText: vi.fn(), planGraph },
    });

    const res = await app.request("/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: "proj-1",
        message: "Build a hero espresso ad workflow",
        nodes: [],
        edges: [],
      }),
    });

    expect(res.status).toBe(200);
    const json = (await res.json()) as { success: boolean; data: { operations: unknown[] } };
    expect(json.success).toBe(true);
    expect(json.data.operations).toHaveLength(4);
  });

  it("maps FlowLlmNotConfiguredError to 503", async () => {
    const app = createFlowAiRoute({
      getSession: async () => authedSession,
      verifyAccess: async () => ({ error: null }),
      executor: {
        generateText: vi.fn().mockRejectedValue(new FlowLlmNotConfiguredError()),
        planGraph: vi.fn(),
      },
    });

    const res = await app.request("/text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: "proj-1", instruction: "Draft copy" }),
    });

    expect(res.status).toBe(503);
  });

  it("maps FlowLlmAuthError to 422 with BYOK_AUTH_FAILED and logs warning", async () => {
    const warn = vi.spyOn(appLogger, "warn").mockImplementation(() => {});
    const app = createFlowAiRoute({
      getSession: async () => authedSession,
      verifyAccess: async () => ({ error: null }),
      executor: {
        generateText: vi.fn(),
        planGraph: vi.fn().mockRejectedValue(new FlowLlmAuthError()),
      },
    });

    const res = await app.request("/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: "proj-1", message: "Build a flow" }),
    });

    expect(res.status).toBe(422);
    const json = (await res.json()) as { success: boolean; error: { code?: string } };
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("BYOK_AUTH_FAILED");
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("maps FlowLlmInvalidBaseUrlError to 422 with INVALID_BASE_URL", async () => {
    const warn = vi.spyOn(appLogger, "warn").mockImplementation(() => {});
    const app = createFlowAiRoute({
      getSession: async () => authedSession,
      verifyAccess: async () => ({ error: null }),
      executor: {
        generateText: vi.fn().mockRejectedValue(new FlowLlmInvalidBaseUrlError()),
        planGraph: vi.fn(),
      },
    });

    const res = await app.request("/text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: "proj-1", instruction: "Draft copy" }),
    });

    expect(res.status).toBe(422);
    const json = (await res.json()) as { success: boolean; error: { code?: string } };
    expect(json.error.code).toBe("INVALID_BASE_URL");
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("never echoes raw upstream SDK error messages to clients", async () => {
    const warn = vi.spyOn(appLogger, "warn").mockImplementation(() => {});
    const app = createFlowAiRoute({
      getSession: async () => authedSession,
      verifyAccess: async () => ({ error: null }),
      executor: {
        generateText: vi
          .fn()
          .mockRejectedValue(
            new Error("Upstream 500 from https://internal-proxy.secret/token=abc"),
          ),
        planGraph: vi.fn(),
      },
    });

    const res = await app.request("/text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: "proj-1", instruction: "Draft copy" }),
    });

    expect(res.status).toBe(500);
    const json = (await res.json()) as { success: boolean; error: { message: string } };
    expect(json.error.message).toBe("Flow text generation failed");
    expect(json.error.message).not.toContain("internal-proxy");
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("prefers BYOK overrides cleanly and ignores server proxy env URLs/models", () => {
    const prevBase = env.ANTHROPIC_BASE_URL;
    const prevModel = env.ANTHROPIC_MODEL;
    const prevDeepseekBase = env.DEEPSEEK_BASE_URL;
    try {
      env.ANTHROPIC_BASE_URL = "https://server-proxy.internal.example/anthropic";
      env.ANTHROPIC_MODEL = "MiniMax-M2.7";
      env.DEEPSEEK_BASE_URL = "https://server-proxy.internal.example/deepseek";
      vi.stubEnv("OPENAI_BASE_URL", "https://server-proxy.internal.example/openai");

      const anthropicResolved = resolveFlowLlmTransport({
        anthropicApiKey: "sk-ant-user-byok",
      });
      expect(anthropicResolved).toEqual({
        kind: "anthropic",
        apiKey: "sk-ant-user-byok",
        baseURL: "https://api.anthropic.com",
        model: "claude-sonnet-4-6",
      });

      const deepseekResolved = resolveFlowLlmTransport({
        deepseekApiKey: "sk-ds-user-byok",
      });
      expect(deepseekResolved).toEqual({
        kind: "openai",
        apiKey: "sk-ds-user-byok",
        baseURL: "https://api.deepseek.com",
        model: "deepseek-chat",
      });

      const openaiResolved = resolveFlowLlmTransport({
        openaiApiKey: "sk-oai-user-byok",
      });
      expect(openaiResolved).toEqual({
        kind: "openai",
        apiKey: "sk-oai-user-byok",
        baseURL: "https://api.openai.com/v1",
        model: "gpt-4o-mini",
      });

      const customResolved = resolveFlowLlmTransport({
        deepseekApiKey: "sk-user-deepseek-test",
        deepseekBaseUrl: "https://custom.deepseek.example",
        deepseekModel: "deepseek-reasoner",
      });
      expect(customResolved).toEqual({
        kind: "openai",
        apiKey: "sk-user-deepseek-test",
        baseURL: "https://custom.deepseek.example",
        model: "deepseek-reasoner",
      });
    } finally {
      env.ANTHROPIC_BASE_URL = prevBase;
      env.ANTHROPIC_MODEL = prevModel;
      env.DEEPSEEK_BASE_URL = prevDeepseekBase;
    }
  });

  it("falls back to server OPENAI_API_KEY, OPENAI_BASE_URL, and OPENAI_MODEL when other LLM keys are unset", () => {
    const prevDeepseekKey = env.DEEPSEEK_API_KEY;
    const prevAnthropicKey = env.ANTHROPIC_API_KEY;
    const prevProtocol = env.AGENT_MODEL_PROTOCOL;
    const prevOpenaiKey = env.OPENAI_API_KEY;
    const prevOpenaiBase = env.OPENAI_BASE_URL;
    const prevOpenaiModel = env.OPENAI_MODEL;
    try {
      env.DEEPSEEK_API_KEY = undefined;
      env.ANTHROPIC_API_KEY = undefined;
      env.AGENT_MODEL_PROTOCOL = "openai-responses";
      env.OPENAI_API_KEY = undefined;
      env.OPENAI_BASE_URL = undefined;
      vi.stubEnv("OPENAI_API_KEY", "sk-openai-server-test");
      vi.stubEnv("OPENAI_BASE_URL", "https://api.deepseek.com");
      vi.stubEnv("OPENAI_MODEL", "deepseek-chat");

      expect(resolveFlowLlmTransport()).toEqual({
        kind: "openai",
        apiKey: "sk-openai-server-test",
        baseURL: "https://api.deepseek.com",
        model: "deepseek-chat",
      });
    } finally {
      env.DEEPSEEK_API_KEY = prevDeepseekKey;
      env.ANTHROPIC_API_KEY = prevAnthropicKey;
      env.AGENT_MODEL_PROTOCOL = prevProtocol;
      env.OPENAI_API_KEY = prevOpenaiKey;
      env.OPENAI_BASE_URL = prevOpenaiBase;
      env.OPENAI_MODEL = prevOpenaiModel;
    }
  });

  it("blocks unsafe custom base URLs for SSRF protection and enforces HTTPS unless self-hosted", async () => {
    const blocked = [
      "ftp://api.openai.com/v1",
      "http://api.openai.com/v1",
      "https://user:pass@api.openai.com/v1",
      "https://api.openai.com/v1?token=1",
      "https://api.openai.com/v1#frag",
      "https://localhost/v1",
      "https://127.0.0.1/v1",
      "https://10.0.0.5/v1",
      "https://172.16.0.1/v1",
      "https://192.168.1.10/v1",
      "https://169.254.169.254/latest/meta-data",
      "https://[::1]/v1",
      "https://llm.local/v1",
      "https://model.internal/v1",
      "https://minio:9000",
      "https://postgres:5432",
      "https://api:3000",
      "https://worker:8787",
    ];
    for (const url of blocked) {
      expect(() => assertSafeCustomBaseUrl(url), url).toThrow(FlowLlmInvalidBaseUrlError);
    }

    expect(assertSafeCustomBaseUrl("https://custom.deepseek.example/v1/")).toBe(
      "https://custom.deepseek.example/v1",
    );

    vi.stubEnv("SELF_HOST_MODE", "true");
    expect(assertSafeCustomBaseUrl("http://gateway.example.com/v1")).toBe(
      "http://gateway.example.com/v1",
    );
    expect(() => assertSafeCustomBaseUrl("http://127.0.0.1:8080/v1")).toThrow(
      FlowLlmInvalidBaseUrlError,
    );

    const executor = createDefaultFlowAiExecutor();
    await expect(
      executor.generateText(
        { projectId: "proj-1", instruction: "Hello", mode: "generate", upstreamTexts: [] },
        { openaiApiKey: "sk-test", openaiBaseUrl: "https://169.254.169.254/v1" },
      ),
    ).rejects.toThrow(FlowLlmInvalidBaseUrlError);
  });

  it("uses strict anyOf variant schemas with schema bounds for emit_flow_plan", () => {
    const operations = FLOW_PLAN_TOOL_SCHEMA.properties.operations;
    expect(operations.maxItems).toBe(40);
    expect(operations.items.anyOf).toHaveLength(4);
    const addNode = operations.items.anyOf[0];
    expect(addNode.properties.refId.maxLength).toBe(64);
    expect(addNode.properties.title.maxLength).toBe(120);
    expect(addNode.properties.column.maximum).toBe(8);
    expect(addNode.properties.row.maximum).toBe(12);
  });
});
