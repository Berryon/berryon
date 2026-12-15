import { createHash } from "node:crypto";
import { layerMetadataSchema } from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { generationAttempts, generationTasks } from "../db/schema";
import type { ClaimedTaskExecutionPayload } from "../lib/generation-task-repository";
import type { GenerateImageResult, GenerateVideoResult } from "../lib/generation-types";

// Legacy adapters discard the upstream URLs. Only spill moderated bytes on delivery
// failure, never on the happy path or into the client-visible task payload.
export type Delivery = {
  durationMs: number;
  providerRequestId: string | null;
} & (
  | { images: GenerateImageResult[] }
  | {
      video: GenerateVideoResult;
      metadata: {
        width: number;
        height: number;
        duration: number | null;
        resolution: string | null;
      };
    }
);

const endpoint = "legacy-delivery-v1";
const key = (id: string) => `${endpoint}:${id}`;

// Bound raw bytes before base64, JSON serialization and WAL amplification.
// The process can write four maximum-size batches or more smaller ones at once.
export const MAX_CHECKPOINT_BYTES = 4 * 1024 * 1024;
const MAX_PENDING_BYTES = 4 * MAX_CHECKPOINT_BYTES;
let pendingBytes = 0;

function deliveryBytes(delivery: Delivery) {
  return "video" in delivery
    ? delivery.video.videoData.length
    : delivery.images.reduce((sum, image) => sum + image.imageData.length, 0);
}

export function fitsCheckpoint(delivery: Delivery) {
  return deliveryBytes(delivery) <= MAX_CHECKPOINT_BYTES;
}

const sha256 = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");
const fingerprint = (task: ClaimedTaskExecutionPayload) =>
  sha256(JSON.stringify(task.requestPayload));

function integrity(data: Buffer) {
  return { byteLength: data.length, sha256: sha256(data) };
}

function encode(task: ClaimedTaskExecutionPayload, delivery: Delivery) {
  if ("video" in delivery) {
    const video = delivery.video;
    return {
      ...delivery,
      taskType: task.type,
      video: {
        ...video,
        ...integrity(video.videoData),
        videoData: video.videoData.toString("base64"),
      },
    };
  }
  return {
    ...delivery,
    taskType: task.type,
    imageCount: delivery.images.length,
    images: delivery.images.map((image) => ({
      ...image,
      ...integrity(image.imageData),
      imageData: image.imageData.toString("base64"),
    })),
  };
}

const dimensions = { width: z.int().nonnegative(), height: z.int().nonnegative() };
const timing = { durationMs: z.number().nonnegative() };
const media = {
  ...timing,
  byteLength: z.int().positive().max(MAX_CHECKPOINT_BYTES),
  sha256: z.string().length(64),
};
const common = { ...timing, providerRequestId: z.string().nullable() };
const checkpointSchema = z.discriminatedUnion("taskType", [
  z.strictObject({
    ...common,
    taskType: z.literal("image_generate"),
    imageCount: z.int().positive(),
    images: z
      .array(
        z.object({
          ...media,
          ...dimensions,
          mimeType: z.string().regex(/^image\/[^\s/]+$/i),
          imageData: z.string(),
          layerMetadata: layerMetadataSchema.optional(),
        }),
      )
      .min(1),
  }),
  z.strictObject({
    ...common,
    taskType: z.enum(["video_generate", "video_edit"]),
    video: z.object({
      ...media,
      mimeType: z.string().regex(/^video\/[^\s/]+$/i),
      videoData: z.string(),
      providerRequestId: z.string().optional(),
    }),
    metadata: z.object({
      ...dimensions,
      duration: z.number().nullable(),
      resolution: z.string().nullable(),
    }),
  }),
]);

function decode(data: string, byteLength: number, digest: string) {
  if (data.length !== Math.ceil(byteLength / 3) * 4) return null;
  const bytes = Buffer.from(data, "base64");
  // Node silently accepts malformed base64. Require its exact canonical encoding.
  if (bytes.length !== byteLength || bytes.toString("base64") !== data || sha256(bytes) !== digest)
    return null;
  return bytes;
}

export async function loadDelivery(
  task: ClaimedTaskExecutionPayload,
): Promise<Delivery | "invalid" | null> {
  if (task.attemptCount === 1) return null;
  const [attempt] = await db
    .select({
      outputs: generationAttempts.providerOutputs,
      fingerprint: generationAttempts.inputFingerprint,
    })
    .from(generationAttempts)
    .where(
      and(
        eq(generationAttempts.taskId, task.id),
        eq(generationAttempts.submissionKey, key(task.id)),
      ),
    );
  if (!attempt) return null;
  if (
    attempt.fingerprint !== fingerprint(task) ||
    !Array.isArray(attempt.outputs) ||
    attempt.outputs.length !== 1
  )
    return "invalid";
  const parsed = checkpointSchema.safeParse(attempt.outputs[0]);
  if (!parsed.success || parsed.data.taskType !== task.type) return "invalid";
  const stored = parsed.data;
  const { durationMs, providerRequestId } = stored;
  if ("video" in stored) {
    const { byteLength, sha256, videoData, ...video } = stored.video;
    const bytes = decode(videoData, byteLength, sha256);
    if (!bytes) return "invalid";
    return {
      durationMs,
      providerRequestId,
      metadata: stored.metadata,
      video: { ...video, videoData: bytes },
    };
  }
  if (stored.images.length !== stored.imageCount) return "invalid";
  const images: GenerateImageResult[] = [];
  let total = 0;
  for (const { byteLength, sha256, imageData, ...image } of stored.images) {
    total += byteLength;
    if (total > MAX_CHECKPOINT_BYTES) return "invalid";
    const bytes = decode(imageData, byteLength, sha256);
    if (!bytes) return "invalid";
    images.push({ ...image, imageData: bytes });
  }
  return { durationMs, providerRequestId, images };
}

export async function saveDelivery(task: ClaimedTaskExecutionPayload, delivery: Delivery) {
  const bytes = deliveryBytes(delivery);
  if (!bytes || bytes > MAX_CHECKPOINT_BYTES || pendingBytes + bytes > MAX_PENDING_BYTES)
    return false;
  pendingBytes += bytes;
  try {
    const encoded = encode(task, delivery);
    const now = new Date();
    return await db.transaction(async (tx) => {
      const [owned] = await tx
        .select({ id: generationTasks.id })
        .from(generationTasks)
        .where(
          and(
            eq(generationTasks.id, task.id),
            eq(generationTasks.attemptCount, task.attemptCount),
            eq(generationTasks.status, "running"),
            eq(generationTasks.executionEngine, "legacy_worker"),
          ),
        )
        .for("update");
      if (!owned) return false;
      await tx.insert(generationAttempts).values({
        taskId: task.id,
        number: task.attemptCount,
        submissionKey: key(task.id),
        provider: task.provider,
        providerModel: task.providerModel,
        providerEndpoint: endpoint,
        inputFingerprint: fingerprint(task),
        status: "succeeded",
        providerDeadlineAt: now,
        finishedAt: now,
        providerOutputs: [encoded],
      });
      return true;
    });
  } catch {
    // Drizzle errors can contain the entire parameter list, including private media.
    console.warn("[Worker] Failed to checkpoint delivery", { taskId: task.id });
    return false;
  } finally {
    pendingBytes -= bytes;
  }
}

export async function clearDelivery(taskId: string, database: Pick<typeof db, "delete"> = db) {
  await database
    .delete(generationAttempts)
    .where(eq(generationAttempts.submissionKey, key(taskId)));
}

// A cancellation or a worker exit just after settlement can bypass ordinary cleanup.
export async function clearTerminalDeliveries() {
  await db.execute(sql`
    DELETE FROM generation_attempts a USING generation_tasks t
    WHERE a.task_id = t.id AND a.provider_endpoint = ${endpoint}
      AND t.execution_engine = 'legacy_worker'
      AND (t.status IN ('succeeded', 'failed', 'cancelled') OR t.deleted_at IS NOT NULL)
  `);
}
