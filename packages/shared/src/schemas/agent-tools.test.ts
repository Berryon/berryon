import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  agentToolDefinitionSchema,
  agentToolMetadataSchema,
  agentToolRenderHintSchema,
} from "./agent-tools";

const anthropicTool = {
  name: "generate_image",
  description: "Generate an AI image and place it on the canvas.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      prompt: { type: "string" },
    },
    required: ["prompt"],
    additionalProperties: false,
  },
};

describe("agent tool schemas", () => {
  it("accepts a runtime tool definition with execution and render metadata", () => {
    const parsed = agentToolDefinitionSchema.parse({
      name: "generate_image",
      inputSchema: z.object({ prompt: z.string() }),
      resultSchema: z.object({ taskId: z.string() }),
      anthropicTool,
      execution: "server",
      mutatesCanvas: true,
      costsCredits: true,
      requiresConfirmation: false,
      parallelSafe: false,
      renderHint: {
        labelKey: "canvas.agent.tools.generateImage",
        icon: "image",
        resultCard: "media",
      },
    });

    expect(parsed.name).toBe("generate_image");
    expect(parsed.renderHint.resultCard).toBe("media");
  });

  it("keeps UI-facing tool metadata serializable", () => {
    const parsed = agentToolMetadataSchema.parse({
      name: "move_shape",
      execution: "client",
      mutatesCanvas: true,
      costsCredits: false,
      requiresConfirmation: false,
      parallelSafe: false,
      renderHint: {
        labelKey: "canvas.agent.tools.moveShape",
        icon: "move",
        resultCard: "canvas",
      },
    });

    expect(parsed).not.toHaveProperty("inputSchema");
    expect(parsed).not.toHaveProperty("resultSchema");
    expect(parsed.renderHint.labelKey).toBe("canvas.agent.tools.moveShape");
  });

  it("rejects invalid render hints and execution types", () => {
    expect(() =>
      agentToolRenderHintSchema.parse({
        icon: "image",
        resultCard: "media",
      }),
    ).toThrow();

    expect(() =>
      agentToolMetadataSchema.parse({
        name: "bad_tool",
        execution: "workflow",
        mutatesCanvas: false,
        costsCredits: false,
        requiresConfirmation: false,
        parallelSafe: true,
        renderHint: { labelKey: "canvas.agent.tools.bad", resultCard: "status" },
      }),
    ).toThrow();
  });
});
