import { createHash } from "node:crypto";
import { layerMetadataSchema } from "@repo/shared";
import { and, eq, exists, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { generationAttempts, generationTasks } from "../db/schema";
import type { UploadedImageAsset, UploadedVideoAsset } from "../lib/generation-task-finalization";
import type { ClaimedTaskExecutionPayload } from "../lib/generation-task-repository";
import type { GenerateImageResult, GenerateVideoResult } from "../lib/generation-types";
import { isSelfHostMode } from "../lib/self-host-mode";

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

// Once upload succeeds replay settlement directly, even for videos above the byte limit.
export type UploadedDelivery = {
  durationMs: number;
  providerRequestId: string | null;
} & ({ images: (UploadedImageAsset & { baseKey?: string })[] } | { video: UploadedVideoAsset });

const asset = {
  ...dimensions,
  r2Key: z.string().min(1),
  r2Url: z.url({ protocol: /^https?$/ }),
  fileSize: z.int().positive(),
};
const uploadedSchema = z.discriminatedUnion("taskType", [
  z.strictObject({
    ...common,
    taskType: z.literal("image_generate"),
    images: z
      .array(
        z.strictObject({
          ...asset,
          mimeType: z.string().regex(/^image\/[^\s/]+$/i),
          layerMetadata: layerMetadataSchema.optional(),
          baseKey: z.string().min(1).optional(),
          compositionBaseUrl: asset.r2Url.optional(),
        }),
      )
      .min(1),
  }),
  z.strictObject({
    ...common,
    taskType: z.enum(["video_generate", "video_edit"]),
    video: z.strictObject({
      ...asset,
      mimeType: z.string().regex(/^video\/[^\s/]+$/i),
      duration: z.number().nullable(),
      resolution: z.string().nullable(),
    }),
  }),
]);

// Hash the exact serialized document (jsonb reorders object keys), bound to this task.
const receipt = z.strictObject({ uploaded: z.string(), sha256: z.string().length(64) });
function receiptHash(task: ClaimedTaskExecutionPayload, uploaded: string) {
  return sha256(
    JSON.stringify([task.id, task.userId, task.projectId, fingerprint(task), uploaded]),
  );
}

function decode(data: string, byteLength: number, digest: string) {
  if (data.length !== Math.ceil(byteLength / 3) * 4) return null;
  const bytes = Buffer.from(data, "base64");
  // Node silently accepts malformed base64. Require its exact canonical encoding.
  if (bytes.length !== byteLength || bytes.toString("base64") !== data || sha256(bytes) !== digest)
    return null;
  return bytes;
}

const submissionSchema = z.strictObject({
  requestId: z.string().min(1),
  credentials: z.string().length(64),
  falEndpoint: z.string().min(1).optional(),
});

export type Submission = z.infer<typeof submissionSchema>;
export type ProviderRecovery = (
  | Submission
  | { credentials?: undefined; legacyStartedAt: Date; requestId: string; falEndpoint?: string }
) & { deadline: Date };
const recoveryWindowMs = 24 * 60 * 60_000;

export async function recoveryDeadline(
  task: ClaimedTaskExecutionPayload,
  requestId?: string | null,
) {
  if (!isSelfHostMode() || !requestId) return;
  const [row] = await db
    .select({
      status: generationAttempts.status,
      deadline: generationAttempts.providerDeadlineAt,
      created: generationAttempts.createdAt,
    })
    .from(generationAttempts)
    .where(
      and(
        eq(generationAttempts.taskId, task.id),
        eq(generationAttempts.submissionKey, key(task.id)),
        eq(generationAttempts.number, task.attemptCount),
        inArray(generationAttempts.status, ["submitted", "succeeded", "submitting"]),
      ),
    );
  if (row?.status === "submitting")
    return task.providerRequestId ? new Date(row.created.getTime() + recoveryWindowMs) : undefined;
  return row?.deadline;
}

export function hasPendingSubmission(
  tx: Pick<typeof db, "select">,
  task: Pick<ClaimedTaskExecutionPayload, "id" | "attemptCount">,
  now: Date,
) {
  return exists(
    tx
      .select({ id: generationAttempts.id })
      .from(generationAttempts)
      .where(
        and(
          eq(generationAttempts.taskId, task.id),
          eq(generationAttempts.submissionKey, key(task.id)),
          eq(generationAttempts.number, task.attemptCount),
          or(
            and(
              inArray(generationAttempts.status, ["submitted", "succeeded"]),
              gt(generationAttempts.providerDeadlineAt, now),
            ),
            and(
              eq(generationAttempts.status, "submitting"),
              gt(generationAttempts.createdAt, new Date(now.getTime() - recoveryWindowMs)),
            ),
          ),
        ),
      ),
  );
}

export async function saveSubmission(
  tx: Pick<typeof db, "update">,
  claim: Pick<ClaimedTaskExecutionPayload, "id" | "attemptCount">,
  submission: Submission,
) {
  const [saved] = await tx
    .update(generationAttempts)
    .set({
      status: "submitted",
      providerOutputs: [submission],
      providerDeadlineAt: new Date(Date.now() + recoveryWindowMs),
    })
    .where(
      and(
        eq(generationAttempts.taskId, claim.id),
        eq(generationAttempts.submissionKey, key(claim.id)),
        eq(generationAttempts.number, claim.attemptCount),
        eq(generationAttempts.status, "submitting"),
        isNull(generationAttempts.providerOutputs),
      ),
    )
    .returning({ id: generationAttempts.id });
  if (!saved) throw new Error("Provider submission claim lost");
}

export async function loadDelivery(
  task: ClaimedTaskExecutionPayload,
): Promise<
  Delivery | { recovery: ProviderRecovery } | { uploaded: UploadedDelivery } | "invalid" | null
> {
  if (task.attemptCount === 1) return null;
  const selfHost = isSelfHostMode();
  const [attempt] = await db
    .select({
      status: generationAttempts.status,
      number: generationAttempts.number,
      outputs: generationAttempts.providerOutputs,
      fingerprint: generationAttempts.inputFingerprint,
      ...(selfHost && {
        created: generationAttempts.createdAt,
        deadline: generationAttempts.providerDeadlineAt,
        provider: generationAttempts.provider,
        model: generationAttempts.providerModel,
      }),
    })
    .from(generationAttempts)
    .where(
      and(
        eq(generationAttempts.taskId, task.id),
        eq(generationAttempts.submissionKey, key(task.id)),
      ),
    );
  if (!attempt || attempt.fingerprint !== fingerprint(task)) return "invalid";
  if (
    selfHost &&
    task.providerRequestId &&
    attempt.status === "submitting" &&
    attempt.outputs === null &&
    attempt.number === task.attemptCount &&
    attempt.provider === task.provider &&
    attempt.model === task.providerModel &&
    attempt.created
  ) {
    return {
      recovery: {
        requestId: task.providerRequestId,
        legacyStartedAt: attempt.created,
        deadline: new Date(attempt.created.getTime() + recoveryWindowMs),
      },
    };
  }
  if (selfHost && attempt.status === "submitted") {
    const parsed = submissionSchema.safeParse(attempt.outputs?.[0]);
    if (
      !parsed.success ||
      attempt.outputs?.length !== 1 ||
      !attempt.deadline ||
      attempt.number !== task.attemptCount ||
      attempt.provider !== task.provider ||
      attempt.model !== task.providerModel ||
      parsed.data.requestId !== task.providerRequestId ||
      Boolean(parsed.data.falEndpoint) !== (task.provider === "fal")
    )
      return "invalid";
    return { recovery: { ...parsed.data, deadline: attempt.deadline } };
  }
  if (selfHost && task.providerRequestId && attempt.status === "prepared") return "invalid";
  if (
    attempt.status === "prepared" &&
    attempt.outputs === null &&
    attempt.number === task.attemptCount
  )
    return null;
  if (
    attempt.status !== "succeeded" ||
    !Array.isArray(attempt.outputs) ||
    attempt.outputs.length !== 1
  )
    return "invalid";
  const document = receipt.safeParse(attempt.outputs[0]);
  if (document.success) {
    const { uploaded, sha256 } = document.data;
    if (receiptHash(task, uploaded) !== sha256) return "invalid";
    try {
      const parsed = uploadedSchema.safeParse(JSON.parse(uploaded));
      if (!parsed.success || parsed.data.taskType !== task.type) return "invalid";
      return { uploaded: parsed.data };
    } catch {
      return "invalid";
    }
  }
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

// INSERT needs a FK lock on the task. Reserve the row inside the claim instead.
// A reclaim and a late publisher serialize on this row: either the new number
// fences the old writer, or the completed checkpoint survives the reclaim.
export async function prepareDelivery(
  task: ClaimedTaskExecutionPayload,
  tx: Pick<typeof db, "insert">,
) {
  const recovering = isSelfHostMode() && task.providerRequestId;
  await tx
    .insert(generationAttempts)
    .values({
      taskId: task.id,
      number: task.attemptCount,
      submissionKey: key(task.id),
      provider: task.provider,
      providerModel: task.providerModel,
      providerEndpoint: endpoint,
      inputFingerprint: fingerprint(task),
      // A missing row after a prior claim can come from a pre-upgrade worker.
      // There is no evidence that worker stopped before submitting.
      status: task.attemptCount === 1 ? "prepared" : "submission_unknown",
      providerDeadlineAt: new Date(),
    })
    .onConflictDoUpdate({
      target: generationAttempts.submissionKey,
      set: { number: task.attemptCount },
      setWhere: and(
        eq(generationAttempts.taskId, task.id),
        // A gap means an older worker may already have dispatched this task
        // without updating the recovery row, even if no request ID survived.
        eq(generationAttempts.number, task.attemptCount - 1),
        recovering
          ? inArray(generationAttempts.status, ["submitting", "submitted", "succeeded"])
          : eq(generationAttempts.status, "prepared"),
        recovering ? undefined : isNull(generationAttempts.providerOutputs),
      ),
    });
}

async function transition(
  task: ClaimedTaskExecutionPayload,
  next: { status: "prepared" | "submitting" } | { status: "succeeded"; output: object },
) {
  const publishResult = isSelfHostMode() && next.status === "succeeded";
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
      const [saved] = await tx
        .update(generationAttempts)
        .set({
          status: next.status,
          ...(next.status === "succeeded" && {
            finishedAt: new Date(),
            providerOutputs: [next.output],
          }),
          ...(publishResult && {
            providerDeadlineAt: sql`GREATEST(${generationAttempts.providerDeadlineAt}, ${generationAttempts.createdAt} + interval '24 hours')`,
          }),
        })
        .where(
          and(
            eq(generationAttempts.taskId, task.id),
            eq(generationAttempts.submissionKey, key(task.id)),
            eq(generationAttempts.number, task.attemptCount),
            publishResult
              ? or(
                  eq(generationAttempts.status, "submitted"),
                  and(
                    eq(generationAttempts.status, "submitting"),
                    isNull(generationAttempts.providerOutputs),
                  ),
                )
              : eq(
                  generationAttempts.status,
                  next.status === "submitting" ? "prepared" : "submitting",
                ),
            publishResult ? undefined : isNull(generationAttempts.providerOutputs),
            exists(
              tx
                .select({ id: generationTasks.id })
                .from(generationTasks)
                .where(
                  and(
                    eq(generationTasks.id, task.id),
                    eq(generationTasks.attemptCount, task.attemptCount),
                    eq(generationTasks.status, "running"),
                    eq(generationTasks.executionEngine, "legacy_worker"),
                  ),
                ),
            ),
          ),
        )
        .returning({ id: generationAttempts.id });
      return saved ? ("saved" as const) : ("lost" as const);
    });
  } catch {
    // Drizzle errors can contain the entire parameter list, including private media.
    console.warn("[Worker] Failed to checkpoint delivery", { taskId: task.id });
    return "unknown" as const;
  }
}

// Only an explicit retryable provider error can reopen a claim for generation.
export function beginProviderSubmission(task: ClaimedTaskExecutionPayload) {
  return transition(task, { status: "submitting" });
}

export function allowProviderRetry(task: ClaimedTaskExecutionPayload) {
  return transition(task, { status: "prepared" });
}

function publish(task: ClaimedTaskExecutionPayload, output: object) {
  return transition(task, { status: "succeeded", output });
}

export function saveUploadedDelivery(task: ClaimedTaskExecutionPayload, assets: UploadedDelivery) {
  const uploaded = JSON.stringify({ ...assets, taskType: task.type });
  return publish(task, { uploaded, sha256: receiptHash(task, uploaded) });
}

export async function saveDelivery(task: ClaimedTaskExecutionPayload, delivery: Delivery) {
  const bytes = deliveryBytes(delivery);
  if (!bytes || bytes > MAX_CHECKPOINT_BYTES || pendingBytes + bytes > MAX_PENDING_BYTES)
    return false;
  pendingBytes += bytes;
  try {
    return (await publish(task, encode(task, delivery))) === "saved";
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
