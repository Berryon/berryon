import { z } from "zod";

export const agentViewportBoundsSchema = z.object({
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
});

export const agentContextShapeSchema = z.object({
  id: z.string(),
  type: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number().nonnegative(),
  h: z.number().nonnegative(),
  props: z.record(z.unknown()).optional(),
  meta: z.record(z.unknown()).optional(),
});

export const agentBrandKitSummarySchema = z.object({
  brandName: z.string().optional(),
  styleSummary: z.string().optional(),
  colors: z.array(z.string()).default([]),
  typography: z.string().optional(),
  voice: z.string().optional(),
  updatedAt: z.string().optional(),
});

export const agentAssetMetadataSchema = z.object({
  id: z.string(),
  mediaType: z.enum(["image", "video"]).optional(),
  url: z.string().optional(),
  name: z.string().optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  mimeType: z.string().optional(),
  source: z.string().optional(),
});

export const agentTaskSummarySchema = z.object({
  id: z.string(),
  type: z.string(),
  status: z.string(),
  source: z.string().optional(),
  prompt: z.string().optional(),
  model: z.string().optional(),
  resultCount: z.number().int().nonnegative().optional(),
  updatedAt: z.string().optional(),
});

export const agentContextSchema = z.object({
  shapes: z.array(agentContextShapeSchema),
  selectedShapeIds: z.array(z.string()),
  viewportBounds: agentViewportBoundsSchema,
  brandKit: agentBrandKitSummarySchema.optional(),
  assets: z.array(agentAssetMetadataSchema).default([]),
  taskSummaries: z.array(agentTaskSummarySchema).default([]),
});

export type AgentContext = z.infer<typeof agentContextSchema>;
export type AgentContextInput = z.input<typeof agentContextSchema>;
export type AgentContextShape = z.infer<typeof agentContextShapeSchema>;
export type AgentViewportBounds = z.infer<typeof agentViewportBoundsSchema>;
export type AgentBrandKitSummary = z.infer<typeof agentBrandKitSummarySchema>;
export type AgentAssetMetadata = z.infer<typeof agentAssetMetadataSchema>;
export type AgentTaskSummary = z.infer<typeof agentTaskSummarySchema>;
