import {
  type AgentToolDefinition,
  type AgentToolMetadata,
  agentToolDefinitionSchema,
  agentToolMetadataSchema,
} from "@repo/shared";
import { z } from "zod";
import type { AgentToolHandler } from "./tool-execution";
import {
  handleArrangeShapes,
  handleCreateCharacter,
  handleCreateScript,
  handleDeleteShape,
  handleGenerateImage,
  handleGenerateVideo,
  handleMoveShape,
  handleSelectShape,
  handleUpdateScript,
} from "./tool-handlers";
import {
  buildImageDescription,
  buildVideoDescription,
  imageAspectRatios,
  videoAspectRatios,
} from "./tool-registry-models";

export type AgentRuntimeToolDefinition = AgentToolDefinition & {
  handler?: AgentToolHandler;
};

const taskResultSchema = z
  .object({
    taskId: z.string().optional(),
    status: z.string().optional(),
  })
  .passthrough();

const canvasResultSchema = z
  .object({
    ok: z.boolean().optional(),
    message: z.string().optional(),
  })
  .passthrough();

export const agentToolRegistry: AgentRuntimeToolDefinition[] = [
  defineAgentTool({
    name: "generate_image",
    inputSchema: z.object({
      prompt: z.string(),
      aspectRatio: z.string(),
      numberOfImages: z.number().int().min(1).max(4).optional(),
      modelId: z.string().optional(),
    }),
    resultSchema: taskResultSchema,
    anthropicTool: {
      name: "generate_image",
      description: buildImageDescription(),
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          prompt: {
            type: "string",
            description:
              "Detailed image generation prompt in English. Describe the visual content, style, lighting, and composition.",
          },
          aspectRatio: {
            type: "string",
            enum: imageAspectRatios,
            description: "Aspect ratio for the generated image.",
          },
          numberOfImages: {
            type: "number",
            description:
              "Number of images to generate. Use 1 unless the user explicitly asks for multiple.",
          },
          modelId: {
            type: "string",
            description:
              "Optional image model ID. Use only an ID listed in the current request's Allowed image models; otherwise omit it.",
          },
        },
        required: ["prompt", "aspectRatio"],
        additionalProperties: false,
      },
    },
    execution: "server",
    mutatesCanvas: true,
    costsCredits: true,
    requiresConfirmation: false,
    parallelSafe: false,
    handler: handleGenerateImage,
    renderHint: {
      labelKey: "canvas.agent.tools.generateImage",
      icon: "image",
      resultCard: "media",
    },
  }),
  defineAgentTool({
    name: "generate_video",
    inputSchema: z.object({
      prompt: z.string(),
      aspectRatio: z.string(),
      duration: z.number(),
      modelId: z.string().optional(),
    }),
    resultSchema: taskResultSchema,
    anthropicTool: {
      name: "generate_video",
      description: buildVideoDescription(),
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          prompt: {
            type: "string",
            description:
              "Detailed video prompt in English. Structure: scene environment → character state → action → camera movement → mood. Beat density: max 1 action per 2.5s (5s clip = max 2 beats). Leave first/last 0.5s as safety zones with no key actions.",
          },
          aspectRatio: {
            type: "string",
            enum: videoAspectRatios,
            description: "Aspect ratio for the generated video.",
          },
          duration: {
            type: "number",
            description: "Video duration in seconds.",
          },
          modelId: {
            type: "string",
            description:
              "Optional video model ID. Use only an ID listed in the current request's Allowed video models; otherwise omit it.",
          },
        },
        required: ["prompt", "aspectRatio", "duration"],
        additionalProperties: false,
      },
    },
    execution: "server",
    mutatesCanvas: true,
    costsCredits: true,
    requiresConfirmation: false,
    parallelSafe: false,
    handler: handleGenerateVideo,
    renderHint: {
      labelKey: "canvas.agent.tools.generateVideo",
      icon: "video",
      resultCard: "media",
    },
  }),
  defineAgentTool({
    name: "create_character",
    inputSchema: z.object({
      name: z.string(),
      description: z.string().optional(),
      tags: z.array(z.string()).optional(),
      imagePrompt: z.string(),
      aspectRatio: z.string(),
    }),
    resultSchema: taskResultSchema,
    anthropicTool: {
      name: "create_character",
      description:
        "Create a character with a name, description, and AI-generated reference image placed on the canvas.",
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          name: { type: "string", description: "Character name." },
          description: { type: "string", description: "Brief character description." },
          tags: {
            type: "array",
            items: { type: "string" },
            description: "Character tags (e.g. gender, role, traits).",
          },
          imagePrompt: {
            type: "string",
            description:
              "Character reference sheet prompt in English. Format: left half shows 3/4 face close-up with clear features, right half shows full-body turnaround (front/side/back views) on white background. Include clothing material, color, pattern, and accessory details.",
          },
          aspectRatio: {
            type: "string",
            enum: imageAspectRatios,
            description: "Aspect ratio for the reference image. Use 3:4 for character sheets.",
          },
        },
        required: ["name", "description", "imagePrompt", "aspectRatio"],
        additionalProperties: false,
      },
    },
    execution: "server",
    mutatesCanvas: true,
    costsCredits: true,
    requiresConfirmation: false,
    parallelSafe: false,
    handler: handleCreateCharacter,
    renderHint: {
      labelKey: "canvas.agent.tools.createCharacter",
      icon: "user",
      resultCard: "media",
    },
  }),
  defineAgentTool({
    name: "create_script",
    inputSchema: z.object({
      title: z.string(),
      content: z.string(),
      position: z.object({ x: z.number(), y: z.number() }),
    }),
    resultSchema: canvasResultSchema,
    anthropicTool: {
      name: "create_script",
      description:
        "Create a new script shape on the canvas. Use when the user asks to write or create a script/screenplay.",
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          title: { type: "string", description: "Title of the script." },
          content: { type: "string", description: "Full text content of the script." },
          position: {
            type: "object",
            properties: {
              x: { type: "number", description: "X coordinate on canvas" },
              y: { type: "number", description: "Y coordinate on canvas" },
            },
            required: ["x", "y"],
            additionalProperties: false,
          },
        },
        required: ["title", "content", "position"],
        additionalProperties: false,
      },
    },
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    requiresConfirmation: false,
    parallelSafe: false,
    handler: handleCreateScript,
    renderHint: {
      labelKey: "canvas.agent.tools.createScript",
      icon: "file-text",
      resultCard: "canvas",
    },
  }),
  defineAgentTool({
    name: "update_script",
    inputSchema: z.object({
      shapeId: z.string(),
      title: z.string().optional(),
      content: z.string().optional(),
    }),
    resultSchema: canvasResultSchema,
    anthropicTool: {
      name: "update_script",
      description:
        "Update an existing script shape on the canvas. Can update title, content, or both.",
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          shapeId: {
            type: "string",
            description: "The shape ID of the script to update (e.g. 'shape:abc123').",
          },
          title: {
            type: "string",
            description: "New title for the script. Omit to keep unchanged.",
          },
          content: {
            type: "string",
            description: "New content for the script. Omit to keep unchanged.",
          },
        },
        required: ["shapeId"],
        additionalProperties: false,
      },
    },
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    requiresConfirmation: false,
    parallelSafe: false,
    handler: handleUpdateScript,
    renderHint: {
      labelKey: "canvas.agent.tools.updateScript",
      icon: "file-pen",
      resultCard: "canvas",
    },
  }),
  defineAgentTool({
    name: "move_shape",
    inputSchema: z.object({ shapeId: z.string(), x: z.number(), y: z.number() }),
    resultSchema: canvasResultSchema,
    anthropicTool: {
      name: "move_shape",
      description: "Move a shape to a new position on the canvas.",
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          shapeId: {
            type: "string",
            description: "The shape ID to move (e.g. 'shape:abc123').",
          },
          x: { type: "number", description: "New X coordinate on canvas." },
          y: { type: "number", description: "New Y coordinate on canvas." },
        },
        required: ["shapeId", "x", "y"],
        additionalProperties: false,
      },
    },
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    requiresConfirmation: false,
    parallelSafe: false,
    handler: handleMoveShape,
    renderHint: {
      labelKey: "canvas.agent.tools.moveShape",
      icon: "move",
      resultCard: "canvas",
    },
  }),
  defineAgentTool({
    name: "delete_shape",
    inputSchema: z.object({ shapeId: z.string() }),
    resultSchema: canvasResultSchema,
    anthropicTool: {
      name: "delete_shape",
      description: "Delete a shape from the canvas.",
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          shapeId: {
            type: "string",
            description: "The shape ID to delete (e.g. 'shape:abc123').",
          },
        },
        required: ["shapeId"],
        additionalProperties: false,
      },
    },
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    requiresConfirmation: false,
    parallelSafe: false,
    handler: handleDeleteShape,
    renderHint: {
      labelKey: "canvas.agent.tools.deleteShape",
      icon: "trash",
      resultCard: "canvas",
    },
  }),
  defineAgentTool({
    name: "select_shape",
    inputSchema: z.object({ shapeIds: z.array(z.string()) }),
    resultSchema: canvasResultSchema,
    anthropicTool: {
      name: "select_shape",
      description: "Select one or more shapes on the canvas to highlight them for the user.",
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          shapeIds: {
            type: "array",
            items: { type: "string" },
            description: "Array of shape IDs to select (e.g. ['shape:a', 'shape:b']).",
          },
        },
        required: ["shapeIds"],
        additionalProperties: false,
      },
    },
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    requiresConfirmation: false,
    parallelSafe: false,
    handler: handleSelectShape,
    renderHint: {
      labelKey: "canvas.agent.tools.selectShape",
      icon: "mouse-pointer",
      resultCard: "canvas",
    },
  }),
  defineAgentTool({
    name: "arrange_shapes",
    inputSchema: z.object({
      layout: z.enum(["grid", "row", "column", "free"]),
      gap: z.number().optional(),
      positions: z.array(z.object({ shapeId: z.string(), x: z.number(), y: z.number() })),
    }),
    resultSchema: canvasResultSchema,
    anthropicTool: {
      name: "arrange_shapes",
      description:
        "Batch-move shapes to arrange them in a layout (grid, row, column, or free positioning). Calculate positions from shape sizes in canvas context.",
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          layout: {
            type: "string",
            enum: ["grid", "row", "column", "free"],
            description: "Layout type for arranging shapes.",
          },
          gap: { type: "number", description: "Gap in pixels between shapes. Optional." },
          positions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                shapeId: { type: "string", description: "Shape ID to position" },
                x: { type: "number", description: "Target X coordinate" },
                y: { type: "number", description: "Target Y coordinate" },
              },
              required: ["shapeId", "x", "y"],
              additionalProperties: false,
            },
            description: "Array of shape positions.",
          },
        },
        required: ["layout", "positions"],
        additionalProperties: false,
      },
    },
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    requiresConfirmation: false,
    parallelSafe: false,
    handler: handleArrangeShapes,
    renderHint: {
      labelKey: "canvas.agent.tools.arrangeShapes",
      icon: "layout-grid",
      resultCard: "canvas",
    },
  }),
];

export function defineAgentTool(definition: unknown): AgentRuntimeToolDefinition {
  const candidate = definition as Record<string, unknown>;
  const { handler, ...serializableDefinition } = candidate;
  const parsed = agentToolDefinitionSchema.parse(serializableDefinition);
  if (parsed.anthropicTool.name !== parsed.name) {
    throw new Error(
      `Anthropic tool name "${parsed.anthropicTool.name}" must match registry name "${parsed.name}"`,
    );
  }
  if (handler !== undefined && typeof handler !== "function") {
    throw new Error(`Tool handler for "${parsed.name}" must be a function`);
  }
  return { ...parsed, handler: handler as AgentToolHandler | undefined };
}

export function getAgentToolMetadata(
  tools: readonly AgentRuntimeToolDefinition[] = agentToolRegistry,
): AgentToolMetadata[] {
  return tools.map((tool) =>
    agentToolMetadataSchema.parse({
      name: tool.name,
      execution: tool.execution,
      mutatesCanvas: tool.mutatesCanvas,
      costsCredits: tool.costsCredits,
      requiresConfirmation: tool.requiresConfirmation,
      parallelSafe: tool.parallelSafe,
      renderHint: tool.renderHint,
    }),
  );
}

export function getAgentToolDefinition(name: string): AgentRuntimeToolDefinition | undefined {
  return agentToolRegistry.find((tool) => tool.name === name);
}

export function shouldDisableParallelToolUse(
  tools: readonly { name: string }[],
  registry: readonly AgentRuntimeToolDefinition[] = agentToolRegistry,
): boolean {
  const registryByName = new Map(registry.map((tool) => [tool.name, tool]));
  return tools.some((tool) => registryByName.get(tool.name)?.parallelSafe !== true);
}
