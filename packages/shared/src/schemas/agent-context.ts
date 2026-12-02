import { z } from "zod";
import { taskCreditReceiptSchema } from "./generation-task";
import { mediaReferenceSchema } from "./media-reference";

export const agentViewportBoundsSchema = z.object({
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
});

export const MAX_AGENT_CONTEXT_SHAPES = 500;
export const MAX_AGENT_CONTEXT_SELECTED_IDS = 100;
export const MAX_AGENT_CONTEXT_PROPS_KEYS = 100;
export const MAX_AGENT_CONTEXT_STRING_VALUE = 4_000;
export const MAX_AGENT_CONTEXT_PROP_STRING_VALUE = 64_000;
export const MAX_AGENT_CONTEXT_TOTAL_PROP_CHARS = 4_000_000;
export const MAX_AGENT_CONTEXT_ASSETS = 100;
export const MAX_AGENT_CONTEXT_TASK_SUMMARIES = 50;

const agentContextStringSchema = z.string().max(MAX_AGENT_CONTEXT_STRING_VALUE);

const mediaKeys = new Set([
  "assetUrl",
  "url",
  "src",
  "videoUrl",
  "sourceVideoUrl",
  "thumbnailUrl",
  "localPreviewUrl",
]);
function validMediaProperties(value: unknown): boolean {
  const pending: Array<{ value: unknown; field?: string }> = [{ value }];
  while (pending.length) {
    const current = pending.pop()!;
    if (typeof current.value === "string") {
      if (
        current.field &&
        mediaKeys.has(current.field) &&
        !mediaReferenceSchema.safeParse(current.value).success
      )
        return false;
    } else if (Array.isArray(current.value)) {
      for (const item of current.value)
        pending.push({
          value: item,
          field: current.field === "referenceUrls" ? "url" : current.field,
        });
    } else if (current.value && typeof current.value === "object") {
      for (const [field, item] of Object.entries(current.value))
        pending.push({ value: item, field });
    }
  }
  return true;
}

const agentContextPropsSchema = z
  .record(z.string(), z.unknown())
  .refine(validMediaProperties, "Media fields must use uploaded HTTPS resource URLs")
  .refine((value) => Object.keys(value).length <= MAX_AGENT_CONTEXT_PROPS_KEYS, {
    message: `Shape props must have at most ${MAX_AGENT_CONTEXT_PROPS_KEYS} keys`,
  })
  .refine(
    (value) =>
      Object.values(value).every(
        (item) => typeof item !== "string" || item.length <= MAX_AGENT_CONTEXT_PROP_STRING_VALUE,
      ),
    {
      message: `Shape prop strings must be at most ${MAX_AGENT_CONTEXT_PROP_STRING_VALUE} characters`,
    },
  );

export const agentContextShapeSchema = z.object({
  id: agentContextStringSchema,
  type: agentContextStringSchema,
  x: z.number(),
  y: z.number(),
  w: z.number().nonnegative(),
  h: z.number().nonnegative(),
  props: agentContextPropsSchema.optional(),
  meta: agentContextPropsSchema.optional(),
});

export const agentBrandKitSummarySchema = z.object({
  brandName: agentContextStringSchema.optional(),
  styleSummary: agentContextStringSchema.optional(),
  colors: z.array(agentContextStringSchema).max(100).default([]),
  typography: agentContextStringSchema.optional(),
  voice: agentContextStringSchema.optional(),
  updatedAt: agentContextStringSchema.optional(),
});

export const agentAssetMetadataSchema = z.object({
  id: agentContextStringSchema,
  mediaType: z.enum(["image", "video"]).optional(),
  url: mediaReferenceSchema.optional(),
  name: agentContextStringSchema.optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  mimeType: agentContextStringSchema.optional(),
  source: agentContextStringSchema.optional(),
});

export const agentTaskSummarySchema = z.object({
  id: agentContextStringSchema,
  type: agentContextStringSchema,
  status: agentContextStringSchema,
  executionPhase: agentContextStringSchema.optional(),
  source: agentContextStringSchema.optional(),
  prompt: agentContextStringSchema.optional(),
  artifactIntent: agentContextStringSchema.optional(),
  model: agentContextStringSchema.optional(),
  errorCode: agentContextStringSchema.optional(),
  creditReceipt: taskCreditReceiptSchema.optional(),
  resultCount: z.number().int().nonnegative().optional(),
  updatedAt: agentContextStringSchema.optional(),
});

export const agentContextSchema = z
  .object({
    snapshotSequence: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional(),
    shapes: z.array(agentContextShapeSchema).max(MAX_AGENT_CONTEXT_SHAPES),
    selectedShapeIds: z.array(agentContextStringSchema).max(MAX_AGENT_CONTEXT_SELECTED_IDS),
    viewportBounds: agentViewportBoundsSchema,
    brandKit: agentBrandKitSummarySchema.optional(),
    assets: z.array(agentAssetMetadataSchema).max(MAX_AGENT_CONTEXT_ASSETS).default([]),
    taskSummaries: z
      .array(agentTaskSummarySchema)
      .max(MAX_AGENT_CONTEXT_TASK_SUMMARIES)
      .default([]),
  })
  .refine(
    (value) =>
      value.shapes.reduce<number>(
        (total, shape) =>
          total +
          Object.values(shape.props ?? {}).reduce<number>(
            (shapeTotal, item) => shapeTotal + (typeof item === "string" ? item.length : 0),
            0,
          ),
        0,
      ) <= MAX_AGENT_CONTEXT_TOTAL_PROP_CHARS,
    {
      message: `Canvas shape strings must total at most ${MAX_AGENT_CONTEXT_TOTAL_PROP_CHARS} characters`,
    },
  );

export type AgentContext = z.infer<typeof agentContextSchema>;
export type AgentContextInput = z.input<typeof agentContextSchema>;
export type AgentContextShape = z.infer<typeof agentContextShapeSchema>;
export type AgentViewportBounds = z.infer<typeof agentViewportBoundsSchema>;
export type AgentBrandKitSummary = z.infer<typeof agentBrandKitSummarySchema>;
export type AgentAssetMetadata = z.infer<typeof agentAssetMetadataSchema>;
export type AgentTaskSummary = z.infer<typeof agentTaskSummarySchema>;
