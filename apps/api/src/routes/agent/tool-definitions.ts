import { type AgentToolDefinition, agentToolDefinitionSchema } from "@repo/shared";
import { z } from "zod";
import {
  buildImageDescription,
  buildVideoDescription,
  imageAspectRatios,
  videoAspectRatios,
} from "./tool-registry-models";

const imageAspectRatioSchema = z.enum(imageAspectRatios as [string, ...string[]]).catch("1:1");
const videoAspectRatioSchema = z.enum(videoAspectRatios as [string, ...string[]]).catch("16:9");

export const agentToolDefinitions: AgentToolDefinition[] = [
  defineAgentTool({
    name: "generate_image",
    description: buildImageDescription(),
    inputSchema: z.object({
      prompt: z
        .string()
        .describe(
          "Detailed image generation prompt in English. Describe the visual content, style, lighting, and composition.",
        ),
      aspectRatio: imageAspectRatioSchema
        .optional()
        .describe("Aspect ratio for the generated image. Omit to use 1:1."),
      numberOfImages: z
        .number()
        .int()
        .min(1)
        .max(4)
        .optional()
        .describe(
          "Number of images for this single direction. Always use 1 unless the user explicitly requests multiple variants for this direction; never infer extra variants from the number of selected directions.",
        ),
      modelId: z
        .string()
        .optional()
        .describe(
          "Optional image model ID. Use only an ID listed in the current request's Allowed image models; otherwise omit it.",
        ),
    }),
    execution: "server",
    mutatesCanvas: true,
    costsCredits: true,
    parallelSafe: false,
    renderHint: {
      labelKey: "canvas.agent.tools.generateImage",
      icon: "image",
      resultCard: "media",
    },
  }),
  defineAgentTool({
    name: "generate_video",
    description: buildVideoDescription(),
    inputSchema: z.object({
      prompt: z
        .string()
        .describe(
          "Detailed video prompt in English. Structure: scene environment → character state → action → camera movement → mood. Beat density: max 1 action per 2.5s (5s clip = max 2 beats). Leave first/last 0.5s as safety zones with no key actions.",
        ),
      aspectRatio: videoAspectRatioSchema
        .optional()
        .describe("Aspect ratio for the generated video. Omit to use 16:9."),
      duration: z
        .number()
        .int()
        .positive()
        .optional()
        .describe("Video duration in seconds. Omit to use 5 seconds."),
      modelId: z
        .string()
        .optional()
        .describe(
          "Optional video model ID. Use only an ID listed in the current request's Allowed video models; otherwise omit it.",
        ),
    }),
    execution: "server",
    mutatesCanvas: true,
    costsCredits: true,
    parallelSafe: false,
    renderHint: {
      labelKey: "canvas.agent.tools.generateVideo",
      icon: "video",
      resultCard: "media",
    },
  }),
  defineAgentTool({
    name: "create_character",
    description:
      "Create a character with a name, description, and AI-generated reference image placed on the canvas.",
    inputSchema: z.object({
      name: z.string().describe("Character name."),
      description: z.string().optional().describe("Brief character description."),
      tags: z.array(z.string()).optional().describe("Character tags (e.g. gender, role, traits)."),
      imagePrompt: z
        .string()
        .describe(
          "Character reference sheet prompt in English. Format: left half shows 3/4 face close-up with clear features, right half shows full-body turnaround (front/side/back views) on white background. Include clothing material, color, pattern, and accessory details.",
        ),
      aspectRatio: imageAspectRatioSchema
        .optional()
        .describe("Aspect ratio for the reference image. Omit to use 3:4."),
    }),
    execution: "server",
    mutatesCanvas: true,
    costsCredits: true,
    parallelSafe: false,
    renderHint: {
      labelKey: "canvas.agent.tools.createCharacter",
      icon: "user",
      resultCard: "media",
    },
  }),
  defineAgentTool({
    name: "create_script",
    description:
      "Create a new script shape on the canvas. Use when the user asks to write or create a script/screenplay.",
    inputSchema: z.object({
      title: z.string().describe("Title of the script."),
      content: z.string().describe("Full text content of the script."),
      position: z.object({
        x: z.number().describe("X coordinate on canvas."),
        y: z.number().describe("Y coordinate on canvas."),
      }),
    }),
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    parallelSafe: false,
    renderHint: {
      labelKey: "canvas.agent.tools.createScript",
      icon: "file-text",
      resultCard: "canvas",
    },
  }),
  defineAgentTool({
    name: "update_script",
    description:
      "Update an existing script shape on the canvas. Use mode append with only the new text when the user asks to append or preserve existing content; otherwise replace the supplied fields.",
    inputSchema: z.object({
      shapeId: z.string().describe("The shape ID of the script to update (e.g. 'shape:abc123')."),
      title: z.string().optional().describe("New title for the script. Omit to keep unchanged."),
      content: z
        .string()
        .optional()
        .describe("New content for the script. Omit to keep unchanged."),
      mode: z
        .enum(["replace", "append"])
        .optional()
        .describe("Use append to add content after the existing text without replacing it."),
    }),
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    parallelSafe: false,
    renderHint: {
      labelKey: "canvas.agent.tools.updateScript",
      icon: "file-pen",
      resultCard: "canvas",
    },
  }),
  defineAgentTool({
    name: "move_shape",
    description: "Move a shape to a new position on the canvas.",
    inputSchema: z.object({
      shapeId: z.string().describe("The shape ID to move (e.g. 'shape:abc123')."),
      x: z.number().describe("New X coordinate on canvas."),
      y: z.number().describe("New Y coordinate on canvas."),
    }),
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    parallelSafe: false,
    renderHint: {
      labelKey: "canvas.agent.tools.moveShape",
      icon: "move",
      resultCard: "canvas",
    },
  }),
  defineAgentTool({
    name: "delete_shape",
    description: "Delete a shape from the canvas.",
    inputSchema: z.object({
      shapeId: z.string().describe("The shape ID to delete (e.g. 'shape:abc123')."),
    }),
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    parallelSafe: false,
    renderHint: {
      labelKey: "canvas.agent.tools.deleteShape",
      icon: "trash",
      resultCard: "canvas",
    },
  }),
  defineAgentTool({
    name: "select_shape",
    description: "Select one or more shapes on the canvas to highlight them for the user.",
    inputSchema: z.object({
      shapeIds: z
        .array(z.string())
        .describe("Array of shape IDs to select (e.g. ['shape:a', 'shape:b'])."),
    }),
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    parallelSafe: false,
    renderHint: {
      labelKey: "canvas.agent.tools.selectShape",
      icon: "mouse-pointer",
      resultCard: "canvas",
    },
  }),
  defineAgentTool({
    name: "arrange_shapes",
    description:
      "Batch-move shapes to arrange them in a layout (grid, row, column, or free positioning). Calculate positions from shape sizes in canvas context.",
    inputSchema: z.object({
      layout: z
        .enum(["grid", "row", "column", "free"])
        .describe("Layout type for arranging shapes."),
      gap: z.number().optional().describe("Gap in pixels between shapes. Optional."),
      positions: z
        .array(
          z.object({
            shapeId: z.string().describe("Shape ID to position."),
            x: z.number().describe("Target X coordinate."),
            y: z.number().describe("Target Y coordinate."),
          }),
        )
        .describe("Array of shape positions."),
    }),
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    parallelSafe: false,
    renderHint: {
      labelKey: "canvas.agent.tools.arrangeShapes",
      icon: "layout-grid",
      resultCard: "canvas",
    },
  }),
];

export function defineAgentTool(definition: unknown): AgentToolDefinition {
  return agentToolDefinitionSchema.parse(definition);
}
