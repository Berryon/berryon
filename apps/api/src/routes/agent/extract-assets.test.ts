import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../../env";

const mockMessagesCreate = vi.hoisted(() => vi.fn());

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: { id: "user-1", name: "Tester", email: "test@example.com" },
    session: { id: "sess-1" },
  }),
}));

vi.mock("../ai-images/helpers", () => ({
  verifyProjectAccess: vi.fn().mockResolvedValue({ error: null }),
}));

vi.mock("@anthropic-ai/sdk", () => ({
  default: vi.fn().mockImplementation(function MockAnthropic() {
    return {
      messages: { create: (...args: unknown[]) => mockMessagesCreate(...args) },
    };
  }),
}));

import extractAssetsRoute from "./extract-assets";

describe("extract-assets route", () => {
  beforeEach(() => {
    env.ANTHROPIC_API_KEY = "test-api-key";
    mockMessagesCreate.mockReset();
    mockMessagesCreate.mockResolvedValue({
      content: [
        {
          type: "text",
          text: `<assets>
  <asset name="Courier" category="character">
    <prompt>Three-quarter studio costume reference of a courier in a waxed navy rain coat.</prompt>
  </asset>
</assets>`,
        },
      ],
    });
  });

  it("applies upgraded style guidance without studio names and parses XML assets", async () => {
    const app = new Hono().route("/", extractAssetsRoute);
    const res = await app.request("/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: "proj-1",
        scriptShapeId: "shape:script-1",
        scriptTitle: "Harbor Rain",
        scriptContent: "The courier holds a brass lantern at the foggy ferry dock.",
        styleId: "3d-render",
      }),
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: { assets: Array<{ name: string; category: string; prompt: string }> };
    };
    expect(body.data.assets).toEqual([
      {
        name: "Courier",
        category: "character",
        prompt: "Three-quarter studio costume reference of a courier in a waxed navy rain coat.",
      },
    ]);

    const prompt = mockMessagesCreate.mock.calls[0]?.[0]?.messages?.[0]?.content as string;
    expect(prompt).toContain("Visual Style Lock");
    expect(prompt).not.toContain("Pixar");
    expect(prompt).not.toContain("Hollywood");
  });
});
