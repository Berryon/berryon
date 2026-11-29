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

import generateStoryboardTableRoute from "./generate-storyboard-table";

describe("generate-storyboard-table route", () => {
  beforeEach(() => {
    env.ANTHROPIC_API_KEY = "test-api-key";
    mockMessagesCreate.mockReset();
    mockMessagesCreate.mockResolvedValue({
      content: [
        {
          type: "text",
          text: `<scenes>
  <scene name="Ferry Dock">
    <row name="Opening Wide" timeRange="0:00-0:05" shotType="wide">
      <cameraWork>Slow dolly forward</cameraWork>
      <soundEffect>Harbor foghorn and light rain</soundEffect>
      <dialogue></dialogue>
      <visual>Wide wet dock in blue-hour mist as a single courier steps under the pier lamp.</visual>
    </row>
  </scene>
</scenes>`,
        },
      ],
    });
  });

  it("enforces language matching and physical motion pacing while parsing storyboard XML", async () => {
    const app = new Hono().route("/", generateStoryboardTableRoute);
    const res = await app.request("/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: "proj-1",
        scriptShapeId: "shape:script-1",
        scriptTitle: "Harbor Rain",
        scriptContent: "A courier steps onto the wet pier as the ferry horn echoes across the bay.",
      }),
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: { scenes: Array<{ name: string; rows: Array<{ name: string; shotType: string }> }> };
    };
    expect(body.data.scenes).toHaveLength(1);
    expect(body.data.scenes[0]?.name).toBe("Ferry Dock");
    expect(body.data.scenes[0]?.rows[0]?.shotType).toBe("wide");

    const prompt = mockMessagesCreate.mock.calls[0]?.[0]?.messages?.[0]?.content as string;
    expect(prompt).toContain("Match the language of the input script");
    expect(prompt).toContain("1 clear physical action per 2.5–3 seconds");
  });
});
