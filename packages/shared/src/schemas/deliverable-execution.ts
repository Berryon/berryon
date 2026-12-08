import { z } from "zod";
import { mediaReferenceSchema } from "./media-reference";

const roleKey = z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/);
export const slotInstanceKeySchema = z.string().regex(/^[a-z][a-z0-9_-]{0,63}\.[1-9]\d?$/);
export const deliverableToolInputSchema = z.strictObject({
  deliverableId: z.guid(),
  slotKey: slotInstanceKeySchema,
});
export const deliverableBindingsSchema = z
  .record(
    roleKey,
    z
      .array(
        z.union([
          z.string().trim().min(1).max(10000),
          z.strictObject({ resource: mediaReferenceSchema, mediaType: z.string().max(80) }),
        ]),
      )
      .max(32),
  )
  .refine((v) => Object.keys(v).length <= 32);
export const deliverableQuoteRequestSchema = z.strictObject({
  skillId: roleKey,
  version: z.string().min(1).max(128),
  roleBindings: deliverableBindingsSchema,
  direction: z.string().trim().max(4000).default(""),
});
export const deliverableArtifactSchema = z.strictObject({
  assetId: z.guid(),
  url: mediaReferenceSchema,
  mimeType: z.string(),
  filename: z.string(),
  width: z.int().positive(),
  height: z.int().positive(),
});
export const deliverableSlotStatusSchema = z.strictObject({
  slotKey: slotInstanceKeySchema,
  finalPixels: z.strictObject({ width: z.int().positive(), height: z.int().positive() }).optional(),
  name: z.object({ en: z.string(), "zh-CN": z.string() }),
  state: z.enum(["pending", "running", "ready", "failed", "blocked", "paused"]),
  attempt: z.int().nonnegative(),
  taskId: z.guid().nullable(),
  failureReason: z.string().nullable(),
  microUsd: z.int().nonnegative(),
  artifact: deliverableArtifactSchema.nullable(),
  composition: z.literal("campaign-source-and-type").optional(),
  dependsOn: z.array(slotInstanceKeySchema),
});
export const deliverableStatusSchema = z.strictObject({
  deliverableId: z.guid(),
  projectId: z.guid(),
  runId: z.guid(),
  submissionId: z.guid(),
  skillId: z.string(),
  version: z.string(),
  title: z.string(),
  complete: z.boolean(),
  slots: z.array(deliverableSlotStatusSchema),
  manifest: z.array(deliverableArtifactSchema),
});
export type DeliverableStatus = z.infer<typeof deliverableStatusSchema>;
export type DeliverableBindings = z.infer<typeof deliverableBindingsSchema>;
export type DeliverableQuoteRequest = z.infer<typeof deliverableQuoteRequestSchema>;
