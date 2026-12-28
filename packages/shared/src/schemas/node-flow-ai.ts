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
