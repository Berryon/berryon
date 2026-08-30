import {
  type AgentToolDefinition,
  agentToolDefinitionSchema,
  committedConstraintsSchema,
} from "@repo/shared";
import { z } from "zod";
import {
  buildImageDescription,
  buildVideoDescription,
  imageAspectRatios,
  videoAspectRatios,
} from "./tool-registry-models";

const imageAspectRatioSchema = z.enum(imageAspectRatios as [string, ...string[]]).catch("1:1");
const videoAspectRatioSchema = z.enum(videoAspectRatios as [string, ...string[]]).catch("16:9");
const moveShapeIdSchema = z.string().describe("The shape ID to move (e.g. 'shape:abc123').");
const relativePlacementSchema = z.object({
  referenceShapeIds: z
    .array(z.string())
    .min(1)
    .max(6)
    .describe("All existing shapes whose combined bounds define the reference group."),
  side: z
    .enum(["above", "below", "left", "right"])
    .describe("Side of the reference group on which to place the moving shape."),
  align: z
    .enum(["start", "center", "end"])
    .describe("Cross-axis alignment against the combined reference bounds."),
  gap: z
    .number()
    .nonnegative()
    .describe("Exact non-negative gap to preserve or establish between the shapes."),
});

export const relativeMoveOnlyInputSchema = z.object({
  shapeId: moveShapeIdSchema,
  relative: relativePlacementSchema,
});

export const agentToolDefinitions: AgentToolDefinition[] = [
  defineAgentTool({
    name: "generate_image",
    description: buildImageDescription(),
    inputSchema: z.object({
      prompt: z
        .string()
        .describe(
          "English image prompt in this order: exact deliverable and transformation; observable category cues; key details; requested changes; critical invariants; composition and style. For work based on an existing definition or identity, repeat every exact identity-bearing name; generic placeholders such as 'the brand name' or 'same identity' are invalid. Physical packaging must show its form and visible structure rather than read as a poster unless the user explicitly requests flat artwork. With reference images, refer to each by position and role, avoid restating every visible detail, and repeat only critical invariants.",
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
      artifactIntent: z
        .string()
        .min(1)
        .max(160)
        .optional()
        .describe(
          "For Agent V2, name one exact artifact form and intended use, such as cast-metal desk paperweight product render or rigid-box packaging front. Do not use a generic label to hide an unresolved choice among multiple deliverables.",
        ),
      supersedesShapeIds: z
        .array(z.string())
        .max(6)
        .optional()
        .describe(
          "Existing canvas shape IDs this new output replaces. Use only when the user asks to refine, revise, replace, or create a new final version from those shapes.",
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
    name: "create_script",
    description:
      "Create a text note on the canvas. Use only when the user explicitly asks to place a script, definition, brief, specification, checklist, or other text document on the canvas; do not use it for discussion-only advice.",
    inputSchema: z.object({
      title: z.string().describe("Title of the script."),
      content: z.string().describe("Full text content of the script."),
      primaryArtifact: z
        .string()
        .min(1)
        .max(160)
        .optional()
        .describe(
          "Required for a product or design definition, brief, or specification: name one exact primary deliverable form and intended use. Choose one when the user delegated the definition; do not list alternatives as peer deliverables.",
        ),
      committedIdentity: z
        .string()
        .min(1)
        .max(120)
        .optional()
        .describe(
          "Required when this definition commits an exact brand, product, campaign, event, or series name. Send only the exact name, without labels, quotes, alternatives, or placeholder qualifiers. Omit when the document defines no named identity.",
        ),
      committedConstraints: committedConstraintsSchema
        .optional()
        .describe(
          "Required when a formal definition commits durable design rules. Copy short atomic phrases verbatim from the visible document: preserve lists approved rules; avoid lists forbidden cues. Do not translate, merge alternatives, or include provisional ideas.",
        ),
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
      "Update an existing script shape on the canvas. When the user asks to append or preserve existing content, use mode append, omit title, and send only the newly requested text. Do not restate, summarize, improve, or add sections that the current user request did not ask for. Otherwise replace only the supplied fields.",
    inputSchema: z
      .object({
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
        committedIdentity: z
          .string()
          .min(1)
          .max(120)
          .optional()
          .describe(
            "Provide only when the user explicitly renames or commits the document's exact identity. Omit to preserve the current identity.",
          ),
        committedConstraints: committedConstraintsSchema
          .optional()
          .describe(
            "Provide only when the user explicitly changes the document's committed design rules. Omit to preserve the current constraints.",
          ),
      })
      .refine((input) => input.title !== undefined || input.content !== undefined, {
        path: ["content"],
        message: "Provide title or content for a script update.",
      })
      .refine((input) => input.mode !== "append" || Boolean(input.content?.trim()), {
        path: ["content"],
        message: "Append mode requires non-empty content.",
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
    description:
      "Move one shape while preserving every unrelated shape. Use x and y for an exact absolute destination. Prefer relative when the requested correction is above, below, left, or right of existing shapes: include every shape that defines the reference group, and let the harness calculate the final coordinates from authoritative bounds. For a side-only or reading-order correction, reuse the current neighboring gap from layoutFacts unless the user requests different spacing; do not create unnecessary empty space.",
    inputSchema: z
      .object({
        shapeId: moveShapeIdSchema,
        x: z.number().optional().describe("Absolute target X. Provide together with y."),
        y: z.number().optional().describe("Absolute target Y. Provide together with x."),
        relative: relativePlacementSchema
          .optional()
          .describe("Relative destination. Omit x and y when using this mode."),
      })
      .superRefine((input, refinement) => {
        const hasAbsolute = input.x !== undefined || input.y !== undefined;
        const hasCompleteAbsolute = input.x !== undefined && input.y !== undefined;
        if (
          hasAbsolute !== hasCompleteAbsolute ||
          hasCompleteAbsolute === Boolean(input.relative)
        ) {
          refinement.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Provide either x and y, or relative, but not both.",
          });
        }
        if (
          input.relative?.referenceShapeIds.some(
            (referenceId) =>
              (referenceId.startsWith("shape:") ? referenceId : `shape:${referenceId}`) ===
              (input.shapeId.startsWith("shape:") ? input.shapeId : `shape:${input.shapeId}`),
          )
        ) {
          refinement.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["relative", "referenceShapeIds"],
            message: "The moving shape cannot be its own reference.",
          });
        }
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
      "Batch-move shapes to arrange them in a layout (grid, row, column, or free positioning). When the user names items in an explicit order, first match each item to a shape using artifactIntent, text content, and observed pixels, then place them in that exact reading order; never treat current coordinates or shape-list order as semantic order. The canvas is unbounded: viewport bounds describe only the current camera view, not a page boundary. For a proposal or presentation, submit one complete, compact, centered reading group with aligned edges and consistent gaps. Preserve media aspect ratios and resize media only when the request requires it. Treat fitting script, text, and note cards to their current content as part of layout authorization: after widening a card, reduce obsolete empty height with a compact content-appropriate w and h. If the user says sizes or dimensions must stay unchanged, omit w and h from every position. After reading the canvas, call this tool only when at least one effective position or size change satisfies every user constraint; otherwise explain which protected property would need permission to change before mutating anything.",
    inputSchema: z
      .object({
        layout: z
          .enum(["grid", "row", "column", "free"])
          .describe("Layout type for arranging shapes."),
        gap: z.number().optional().describe("Gap in pixels between shapes. Optional."),
        includeSuperseded: z
          .boolean()
          .optional()
          .describe(
            "Set true only when the current user explicitly asks to show history, iterations, or comparisons. Otherwise omit superseded shapes from positions.",
          ),
        positions: z
          .array(
            z
              .object({
                shapeId: z.string().describe("Shape ID to position."),
                x: z.number().describe("Target X coordinate."),
                y: z.number().describe("Target Y coordinate."),
                w: z.number().positive().optional().describe("Optional target width."),
                h: z.number().positive().optional().describe("Optional target height."),
              })
              .refine((position) => (position.w === undefined) === (position.h === undefined), {
                message: "Provide both w and h when resizing a shape.",
              }),
          )
          .min(1)
          .describe(
            "Non-empty array of unique shape positions. Omit w and h to preserve current dimensions. Include both only when resizing is authorized; preserve media aspect ratios.",
          ),
      })
      .refine(
        (input) =>
          new Set(input.positions.map((position) => position.shapeId)).size ===
          input.positions.length,
        {
          path: ["positions"],
          message: "Each shape can appear at most once.",
        },
      ),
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

export const agentV2ToolDefinitions: AgentToolDefinition[] = [
  defineAgentTool({
    name: "read_canvas",
    description:
      "List or open the authoritative current canvas. Omit shapeIds to page through the current user-facing shape index; provide exact IDs to open shapes. A complete current-canvas inventory includes every visible shape, including visible superseded versions. Targeted multi-shape reads include deterministic layoutFacts; use their rows, bounds, and overlaps for geometric claims instead of guessing from image content. Do not infer or mention storage records outside the returned index. artifactIntent, primaryArtifact, committedIdentity, and committedConstraints are semantic metadata, not visible shape text; never present them as rendered content unless the same words occur in the returned text window. Opened image shapes are shown from verified CDN URLs, while text shapes return an exact bounded window with nextOffset for continuation. This is read-only and needs no user confirmation.",
    inputSchema: z.object({
      shapeIds: z
        .array(z.string())
        .min(1)
        .max(6)
        .optional()
        .describe(
          "Exact shape IDs to open. IDs may include or omit the shape: prefix. Omit to list the canvas index.",
        ),
      includeSuperseded: z
        .boolean()
        .optional()
        .describe(
          "Set true for a complete inventory of the visible canvas or when the user asks to inspect history, iterations, or comparisons. Otherwise superseded shapes are omitted.",
        ),
      textOffset: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe("Start offset for text or script content. Omit for the first window."),
      textLimit: z
        .number()
        .int()
        .min(1)
        .max(8_000)
        .optional()
        .describe("Maximum characters returned per text shape. Defaults to 8000."),
      shapeOffset: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe("Canvas index offset. Used only when shapeIds is omitted."),
      shapeLimit: z
        .number()
        .int()
        .min(1)
        .max(80)
        .optional()
        .describe("Maximum indexed shapes returned. Used only when shapeIds is omitted."),
    }),
    execution: "server",
    mutatesCanvas: false,
    costsCredits: false,
    parallelSafe: true,
    renderHint: {
      labelKey: "canvas.agent.tools.readCanvas",
      icon: "eye",
      resultCard: "none",
    },
  }),
];

export function defineAgentTool(definition: unknown): AgentToolDefinition {
  return agentToolDefinitionSchema.parse(definition);
}
