import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  agentToolDefinitionSchema,
  agentToolMetadataSchema,
  agentToolRenderHintSchema,
} from "./agent-tools";

describe("agent tool schemas", () => {
  it("accepts a provider-neutral runtime tool definition", () => {
    const parsed = agentToolDefinitionSchema.parse({
      name: "generate_image",
      description: "Generate an AI image and place it on the canvas.",
      inputSchema: z.object({ prompt: z.string() }),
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
    expect(parsed.description).toContain("Generate an AI image");
    expect(parsed.renderHint.resultCard).toBe("media");
    expect(parsed).not.toHaveProperty("anthropicTool");
    expect(parsed).not.toHaveProperty("resultSchema");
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
    expect(parsed).not.toHaveProperty("description");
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
