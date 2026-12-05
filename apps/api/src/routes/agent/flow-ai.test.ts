import { describe, expect, it, vi } from "vitest";

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: { id: "user-1", email: "demo@berryon.ai", name: "Demo" },
    session: { id: "sess-1" },
  }),
}));

vi.mock("../ai-images/helpers", () => ({
  verifyProjectAccess: vi.fn().mockResolvedValue({ error: null }),
}));

import { createFlowAiRoute } from "./flow-ai";
import { resolveFlowLlmTransport } from "./flow-ai-llm";

describe("flow-ai routes", () => {
  const authedSession = {
    user: { id: "user-1", email: "demo@berryon.ai", name: "Demo" },
    session: { id: "sess-1" },
  } as unknown as Awaited<ReturnType<typeof import("../../lib/mock-session").getSessionOrMock>>;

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

  it("returns typed graph operations from /plan", async () => {
    const planGraph = vi.fn().mockResolvedValue({
      reply: "Created a brief, hero frame, and 4s video shot connected left-to-right.",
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
          type: "connect" as const,
          source: "brief",
          target: "hero_img",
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
    expect(json.data.operations).toHaveLength(3);
  });

  it("maps missing LLM configuration errors to 503", async () => {
    const app = createFlowAiRoute({
      getSession: async () => authedSession,
      verifyAccess: async () => ({ error: null }),
      executor: {
        generateText: vi
          .fn()
          .mockRejectedValue(new Error("No LLM provider key is configured. Add DEEPSEEK_API_KEY.")),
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

  it("prefers BYOK overrides cleanly in resolveFlowLlmTransport", () => {
    const resolved = resolveFlowLlmTransport({
      deepseekApiKey: "sk-user-deepseek-test",
      deepseekBaseUrl: "https://custom.deepseek.example",
      deepseekModel: "deepseek-reasoner",
    });
    expect(resolved).toEqual({
      kind: "openai",
      apiKey: "sk-user-deepseek-test",
      baseURL: "https://custom.deepseek.example",
      model: "deepseek-reasoner",
    });
  });
});
