import { describe, expect, it } from "vitest";
import { buildAgentModelSessionRequest } from "./request";

describe("buildAgentModelSessionRequest", () => {
  it("defines the shared output and parallel-tool policy", () => {
    const request = buildAgentModelSessionRequest({
      system: [{ text: "Be helpful", cacheHint: "ephemeral" }],
      initialMessages: [{ role: "user", content: "Arrange the canvas" }],
      tools: [
        {
          name: "arrange_shapes",
          description: "Arrange shapes",
          inputSchema: { type: "object", additionalProperties: false },
          parallelSafe: false,
        },
      ],
    });

    expect(request).toEqual({
      system: [{ text: "Be helpful", cacheHint: "ephemeral" }],
      initialMessages: [{ role: "user", content: "Arrange the canvas" }],
      tools: [
        {
          name: "arrange_shapes",
          description: "Arrange shapes",
          inputSchema: { type: "object", additionalProperties: false },
        },
      ],
      maxOutputTokens: 8192,
      disableParallelToolCalls: true,
    });
  });

  it("does not disable parallel calls when no tools are available", () => {
    expect(
      buildAgentModelSessionRequest({
        system: [],
        initialMessages: [{ role: "user", content: "Hello" }],
        tools: [],
      }).disableParallelToolCalls,
    ).toBe(false);
  });

  it("keeps parallel calls enabled when every available tool is safe", () => {
    const request = buildAgentModelSessionRequest({
      system: [],
      initialMessages: [{ role: "user", content: "Inspect the canvas" }],
      tools: [
        {
          name: "inspect_canvas",
          description: "Inspect the canvas",
          inputSchema: { type: "object", additionalProperties: false },
          parallelSafe: true,
        },
      ],
    });

    expect(request.disableParallelToolCalls).toBe(false);
    expect(request.tools[0]).not.toHaveProperty("parallelSafe");
  });
});
