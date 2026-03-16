/**
 * Anthropic Tool Definitions for Agent Heavy Actions
 * These tools use `strict: true` for schema-validated server-side execution.
 */

import type Anthropic from "@anthropic-ai/sdk";

export const AGENT_TOOLS: Anthropic.Tool[] = [
  {
    name: "generate_image",
    description:
      "Generate an AI image and place it on the canvas. Use when the user asks to create, draw, or generate an image.",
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
          enum: ["1:1", "16:9", "9:16", "4:3", "3:4"],
          description: "Aspect ratio for the generated image.",
        },
        numberOfImages: {
          type: "number",
          description: "Number of images to generate (1-4). Default 1.",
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
      required: ["prompt", "aspectRatio", "numberOfImages", "position"],
      additionalProperties: false,
    },
  },
  {
    name: "generate_video",
    description:
      "Generate an AI video and place it on the canvas. Use when the user asks to create a video or animation.",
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
          enum: ["16:9", "9:16"],
          description: "Aspect ratio for the generated video.",
        },
        duration: {
          type: "number",
          description: "Video duration in seconds (5 or 10).",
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
      required: ["prompt", "aspectRatio", "duration", "position"],
      additionalProperties: false,
    },
  },
  {
    name: "create_character_card_with_image",
    description:
      "Create a character card with metadata AND generate a reference image for it. Use when the user asks to create a character with a visual reference.",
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
          enum: ["1:1", "4:3", "3:4"],
          description: "Aspect ratio for the reference image. Use 3:4 for character sheets.",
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
      required: ["name", "description", "tags", "imagePrompt", "aspectRatio", "position"],
      additionalProperties: false,
    },
  },
  {
    name: "parse_script",
    description:
      "Parse a script into storyboard frames. Calls a second LLM to break the script content into ordered frames with descriptions, dialogue, and shot types.",
    strict: true,
    input_schema: {
      type: "object" as const,
      properties: {
        scriptShapeId: {
          type: "string",
          description: "The shape ID of the script on canvas (if it exists).",
        },
        scriptContent: {
          type: "string",
          description: "The full text content of the script to parse.",
        },
        scriptTitle: {
          type: "string",
          description: "Title of the script.",
        },
        position: {
          type: "object",
          properties: {
            x: { type: "number", description: "X coordinate for storyboard placement" },
            y: { type: "number", description: "Y coordinate for storyboard placement" },
          },
          required: ["x", "y"],
          additionalProperties: false,
        },
      },
      required: ["scriptShapeId", "scriptContent", "scriptTitle", "position"],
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
    description: "Update an existing script shape on the canvas. Can update title, content, or both.",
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
  {
    name: "create_character_card",
    description:
      "Create a character card with metadata only (no image generation). Use for quick character creation without a reference image.",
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
          description: "Character tags (e.g. ['female', 'warrior', 'protagonist']).",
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
      required: ["name", "description", "tags", "position"],
      additionalProperties: false,
    },
  },
];
