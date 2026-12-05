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

import expandScriptRoute from "./expand-script";

describe("expand-script route", () => {
  beforeEach(() => {
    env.ANTHROPIC_API_KEY = "test-api-key";
    mockMessagesCreate.mockReset();
    mockMessagesCreate.mockResolvedValue({
      content: [{ type: "text", text: "## Scene 1\nRain strikes the brass awning." }],
    });
  });

  it("expands a script using a language-matching visual storytelling prompt", async () => {
    const app = new Hono().route("/", expandScriptRoute);
    const res = await app.request("/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: "proj-1",
        scriptTitle: "Harbor Rain",
        scriptContent: "A courier pauses under a shelter while waiting for the ferry.",
      }),
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { expandedScript: string } };
    expect(body.data.expandedScript).toContain("Scene 1");

    const prompt = mockMessagesCreate.mock.calls[0]?.[0]?.messages?.[0]?.content as string;
    expect(prompt).toContain("Match the language of the source script");
    expect(prompt).not.toContain("保持中文写作");
    expect(prompt).toContain("Harbor Rain");
  });
});
