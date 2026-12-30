import { z } from "zod";

export const MAX_FLOW_SHOTS = 30;
export const MAX_FLOW_CAST = 6;
export const MAX_FLOW_SCRIPT_LENGTH = 12_000;
export const FLOW_SHOTS_MICRO_USD = 10_000;
export const FLOW_SHOT_LIMITS = { name: 40, look: 500, scene: 1_000, motion: 500, line: 300 };
export const FLOW_SHOT_RATIOS = ["16:9", "9:16", "1:1"] as const;

const idSchema = z.string().min(1).max(128);
const secondsSchema = z.number().int().min(1).max(45);

export const nodeFlowCastSchema = z.strictObject({
  id: idSchema,
  name: z.string().max(FLOW_SHOT_LIMITS.name),
  look: z.string().max(FLOW_SHOT_LIMITS.look),
  nodeId: idSchema.optional(),
});
export type NodeFlowCast = z.infer<typeof nodeFlowCastSchema>;

export const nodeFlowShotSchema = z.strictObject({
  id: idSchema,
  scene: z.string().max(FLOW_SHOT_LIMITS.scene),
  motion: z.string().max(FLOW_SHOT_LIMITS.motion),
  line: z.string().max(FLOW_SHOT_LIMITS.line),
  seconds: secondsSchema,
  speaker: z.string().max(FLOW_SHOT_LIMITS.name).optional(),
  spoken: z.string().max(400).optional(),
  castIds: z.array(idSchema).max(MAX_FLOW_CAST),
  imageNodeId: idSchema.optional(),
  videoNodeId: idSchema.optional(),
});
export type NodeFlowShot = z.infer<typeof nodeFlowShotSchema>;

export const nodeFlowShotTableSchema = z.strictObject({
  aspectRatio: z.enum(FLOW_SHOT_RATIOS),
  imageModel: z.string().min(1).max(160).optional(),
  videoModel: z.string().min(1).max(160).optional(),
  cast: z.array(nodeFlowCastSchema).max(MAX_FLOW_CAST),
  shots: z.array(nodeFlowShotSchema).max(MAX_FLOW_SHOTS),
});
export type NodeFlowShotTable = z.infer<typeof nodeFlowShotTableSchema>;

export const flowShotsRequestSchema = z.object({
  projectId: z.string().min(1),
  script: z.string().trim().min(1).max(MAX_FLOW_SCRIPT_LENGTH),
  approvedMicroUsd: z.number().int().nonnegative().optional(),
});
export type FlowShotsRequest = z.infer<typeof flowShotsRequestSchema>;

const clipped = (length: number) =>
  z
    .string()
    .trim()
    .transform((text) => text.slice(0, length));

export const flowShotsResponseSchema = z.object({
  cast: z
    .array(
      z.object({
        name: clipped(FLOW_SHOT_LIMITS.name).pipe(z.string().min(1)),
        look: clipped(FLOW_SHOT_LIMITS.look),
      }),
    )
    .transform((cast) => cast.slice(0, MAX_FLOW_CAST)),
  shots: z
    .array(
      z.object({
        scene: clipped(FLOW_SHOT_LIMITS.scene).pipe(z.string().min(1)),
        motion: clipped(FLOW_SHOT_LIMITS.motion).default(""),
        line: clipped(FLOW_SHOT_LIMITS.line).default(""),
        speaker: clipped(FLOW_SHOT_LIMITS.name).default(""),
        seconds: z
          .number()
          .finite()
          .transform((value) => Math.min(15, Math.max(2, Math.round(value))))
          .default(5),
        cast: z.array(z.string().trim()).default([]),
      }),
    )
    .min(1)
    .transform((shots) => shots.slice(0, MAX_FLOW_SHOTS)),
});
export type FlowShotsResponse = z.infer<typeof flowShotsResponseSchema>;
