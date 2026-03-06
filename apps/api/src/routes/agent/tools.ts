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
];
