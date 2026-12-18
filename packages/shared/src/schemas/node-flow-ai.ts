import { z } from "zod";
import { mediaReferenceSchema } from "./media-reference";

export function quoteFlowTextMicroUsd(imageCount: number): number {
  return 2_400 + imageCount * 1_200;
}

export const FLOW_TEXT_AI_MODES = ["generate", "refine", "storyboard", "expand"] as const;
export const flowTextAiModeSchema = z.enum(FLOW_TEXT_AI_MODES);
export type FlowTextAiMode = z.infer<typeof flowTextAiModeSchema>;

export const flowTextGenerateRequestSchema = z.object({
  approvedMicroUsd: z.number().int().nonnegative().optional(),
  projectId: z.string().min(1),
  instruction: z.string().trim().min(1).max(4_000),
  mode: flowTextAiModeSchema.default("generate"),
  currentText: z.string().max(12_000).optional(),
  upstreamTexts: z.array(z.string().max(12_000)).max(8).default([]),
  upstreamImages: z.array(mediaReferenceSchema).max(4).default([]),
  shotCount: z.number().int().min(2).max(8).optional(),
});
export type FlowTextGenerateRequest = z.infer<typeof flowTextGenerateRequestSchema>;

export const flowTextStoryboardShotSchema = z.object({
  title: z.string().trim().min(1).max(120),
  prompt: z.string().trim().min(1).max(4_000),
  mediaType: z.enum(["image", "video"]),
});
export type FlowTextStoryboardShot = z.infer<typeof flowTextStoryboardShotSchema>;

export const flowTextGenerateResponseSchema = z.object({
  text: z.string().min(1).max(12_000),
  shots: z.array(flowTextStoryboardShotSchema).max(8).optional(),
});
export type FlowTextGenerateResponse = z.infer<typeof flowTextGenerateResponseSchema>;

export const flowAgentNodeSummarySchema = z.object({
  id: z.string().min(1).max(128),
  type: z.enum(["image", "video", "text", "audio", "playlist"]),
  title: z.string().max(255).optional(),
  text: z.string().max(4_000).optional(),
  prompt: z.string().max(4_000).optional(),
  hasMedia: z.boolean().optional(),
});
export type FlowAgentNodeSummary = z.infer<typeof flowAgentNodeSummarySchema>;

export const flowAgentEdgeSummarySchema = z.object({
  source: z.string().min(1).max(128),
  target: z.string().min(1).max(128),
});
export type FlowAgentEdgeSummary = z.infer<typeof flowAgentEdgeSummarySchema>;

export const flowAgentHistoryItemSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(4_000),
});
export type FlowAgentHistoryItem = z.infer<typeof flowAgentHistoryItemSchema>;

export const flowAgentPlanRequestSchema = z.object({
  projectId: z.string().min(1),
  message: z.string().trim().min(1).max(4_000),
  selectedNodeIds: z.array(z.string().min(1).max(128)).max(50).default([]),
  nodes: z.array(flowAgentNodeSummarySchema).max(100).default([]),
  edges: z.array(flowAgentEdgeSummarySchema).max(200).default([]),
  history: z.array(flowAgentHistoryItemSchema).max(20).default([]),
});
export type FlowAgentPlanRequest = z.infer<typeof flowAgentPlanRequestSchema>;

export const flowAgentOperationSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("add_node"),
    refId: z.string().trim().min(1).max(64),
    nodeType: z.enum(["text", "image", "video", "audio"]),
    title: z.string().trim().max(120).optional(),
    text: z.string().max(12_000).optional(),
    prompt: z.string().max(4_000).optional(),
    column: z.number().int().min(0).max(8).optional(),
    row: z.number().int().min(0).max(12).optional(),
  }),
  z.object({
    type: z.literal("connect"),
    source: z.string().trim().min(1).max(128),
    target: z.string().trim().min(1).max(128),
  }),
  z.object({
    type: z.literal("update_text"),
    nodeId: z.string().trim().min(1).max(128),
    text: z.string().max(12_000),
    title: z.string().trim().max(120).optional(),
  }),
  z.object({
    type: z.literal("update_prompt"),
    nodeId: z.string().trim().min(1).max(128),
    prompt: z.string().max(4_000),
    title: z.string().trim().max(120).optional(),
  }),
]);
export type FlowAgentOperation = z.infer<typeof flowAgentOperationSchema>;

export const flowAgentPlanResponseSchema = z.object({
  reply: z.string().min(1).max(4_000),
  operations: z.array(flowAgentOperationSchema).max(40),
});
export type FlowAgentPlanResponse = z.infer<typeof flowAgentPlanResponseSchema>;
