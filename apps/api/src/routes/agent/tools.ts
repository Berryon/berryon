/**
 * Anthropic Tool Definitions for Agent Heavy Actions
 * These tools use `strict: true` for schema-validated server-side execution.
 * Tool descriptions are built dynamically from the model registry so they stay
 * up-to-date when models are added or removed.
 */

import type Anthropic from "@anthropic-ai/sdk";
import { IMAGE_MODEL_LIST, VIDEO_MODEL_LIST } from "@repo/shared";

interface BuildAgentToolsOptions {
  imageModelPreference?: string;
  videoModelPreference?: string;
}

/**
 * Collect the union of all supported aspect ratios across image models,
 * excluding "auto" (not useful for the agent to request).
 */
function collectImageAspectRatios(): string[] {
  const set = new Set<string>();
  for (const model of IMAGE_MODEL_LIST) {
    for (const ratio of model.supportedAspectRatios) {
      if (ratio !== "auto") set.add(ratio);
    }
  }
  return [...set];
}

/**
 * Collect the union of all supported aspect ratios across video models.
 */
function collectVideoAspectRatios(): string[] {
  const set = new Set<string>();
  for (const model of VIDEO_MODEL_LIST) {
    for (const ratio of model.supportedAspectRatios) {
      set.add(ratio);
    }
  }
  return [...set];
}

/**
 * Build the generate_image tool description with model capabilities.
 */
function buildImageDescription(preference?: string): string {
  const lines = [
    "Generate an AI image and place it on the canvas. Use when the user asks to create, draw, or generate an image.",
    "",
    "Available image models:",
  ];

  for (const model of IMAGE_MODEL_LIST) {
    const ratios = model.supportedAspectRatios.filter((r) => r !== "auto").join(", ");
    lines.push(`- ${model.id}: ${model.name}. Supports ${ratios}`);
  }

  lines.push("");
  if (preference) {
    lines.push(`User prefers: ${preference}`);
  } else {
    lines.push("Choose the best model for the task.");
  }

  return lines.join("\n");
}

/**
 * Build the generate_video tool description with model capabilities.
 */
function buildVideoDescription(preference?: string): string {
  const lines = [
    "Generate an AI video and place it on the canvas. Use when the user asks to create a video or animation.",
    "",
    "Available video models:",
  ];

  for (const model of VIDEO_MODEL_LIST) {
    const durations = model.supportedDurations.join(", ");
    const ratios = model.supportedAspectRatios.join(", ");
    lines.push(`- ${model.id}: ${model.name}. Durations: ${durations}s. Aspect ratios: ${ratios}`);
  }

  lines.push("");
  if (preference) {
    lines.push(`User prefers: ${preference}`);
  } else {
    lines.push("Choose the best model for the task.");
  }

  return lines.join("\n");
}

/**
 * Build the full set of agent tools with dynamic model capability descriptions.
 */
export function buildAgentTools(options?: BuildAgentToolsOptions): Anthropic.Tool[] {
  const imageAspectRatios = collectImageAspectRatios();
  const videoAspectRatios = collectVideoAspectRatios();

  return [
    {
      name: "generate_image",
      description: buildImageDescription(options?.imageModelPreference),
      strict: true,
      input_schema: {
        type: "object" as const,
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
        },
        required: ["prompt", "aspectRatio"],
        additionalProperties: false,
      },
    },
    {
      name: "generate_video",
      description: buildVideoDescription(options?.videoModelPreference),
      strict: true,
      input_schema: {
        type: "object" as const,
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
        },
        required: ["prompt", "aspectRatio", "duration"],
        additionalProperties: false,
      },
    },
    {
      name: "create_character",
      description:
        "Create a character with a name, description, and AI-generated reference image placed on the canvas.",
      strict: true,
      input_schema: {
        type: "object" as const,
        properties: {
          name: {
            type: "string",
            description: "Character name.",
          },
          description: {
            type: "string",
            description: "Brief character description.",
          },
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
            description:
              "Aspect ratio for the reference image. Use 3:4 for character sheets.",
          },
        },
        required: ["name", "description", "imagePrompt", "aspectRatio"],
        additionalProperties: false,
      },
    },
    {
      name: "create_script",
      description:
        "Create a new script shape on the canvas. Use when the user asks to write or create a script/screenplay.",
      strict: true,
      input_schema: {
        type: "object" as const,
        properties: {
          title: {
            type: "string",
            description: "Title of the script.",
          },
          content: {
            type: "string",
            description: "Full text content of the script.",
          },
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
    {
      name: "update_script",
      description:
        "Update an existing script shape on the canvas. Can update title, content, or both.",
      strict: true,
      input_schema: {
        type: "object" as const,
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
    {
      name: "move_shape",
      description: "Move a shape to a new position on the canvas.",
      strict: true,
      input_schema: {
        type: "object" as const,
        properties: {
          shapeId: {
            type: "string",
            description: "The shape ID to move (e.g. 'shape:abc123').",
          },
          x: {
            type: "number",
            description: "New X coordinate on canvas.",
          },
          y: {
            type: "number",
            description: "New Y coordinate on canvas.",
          },
        },
        required: ["shapeId", "x", "y"],
        additionalProperties: false,
      },
    },
    {
      name: "delete_shape",
      description: "Delete a shape from the canvas.",
      strict: true,
      input_schema: {
        type: "object" as const,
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
    {
      name: "select_shape",
      description: "Select one or more shapes on the canvas to highlight them for the user.",
      strict: true,
      input_schema: {
        type: "object" as const,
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
    {
      name: "arrange_shapes",
      description:
        "Batch-move shapes to arrange them in a layout (grid, row, column, or free positioning). Calculate positions from shape sizes in canvas context.",
      strict: true,
      input_schema: {
        type: "object" as const,
        properties: {
          layout: {
            type: "string",
            enum: ["grid", "row", "column", "free"],
            description: "Layout type for arranging shapes.",
          },
          gap: {
            type: "number",
            description: "Gap in pixels between shapes. Optional.",
          },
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
  ];
}
