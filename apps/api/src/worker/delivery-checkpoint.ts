import { createHash } from "node:crypto";
import { MAX_UPLOAD_SIZE } from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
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

// Limit the aggregate raw payload before allocating base64 strings. Large
// deliveries get an in-memory upload retry instead of inflating PostgreSQL.
export function fitsCheckpoint(delivery: Delivery) {
  const bytes =
    "video" in delivery
      ? delivery.video.videoData.length
      : delivery.images.reduce((sum, image) => sum + image.imageData.length, 0);
  return bytes <= MAX_UPLOAD_SIZE;
}

function encode(delivery: Delivery) {
  if ("video" in delivery) {
    const video = delivery.video;
    return { ...delivery, video: { ...video, videoData: video.videoData.toString("base64") } };
  }
  return {
    ...delivery,
    images: delivery.images.map((image) => ({
      ...image,
      imageData: image.imageData.toString("base64"),
    })),
  };
}

export async function loadDelivery(task: ClaimedTaskExecutionPayload): Promise<Delivery | null> {
  if (task.attemptCount === 1) return null;
  const [attempt] = await db
    .select({ outputs: generationAttempts.providerOutputs })
    .from(generationAttempts)
    .where(
      and(
        eq(generationAttempts.taskId, task.id),
        eq(generationAttempts.submissionKey, key(task.id)),
      ),
    );
  if (!attempt) return null;
  const stored = attempt.outputs?.[0] as ReturnType<typeof encode>;
  if (!stored) throw new Error("Missing legacy delivery checkpoint");
  if ("video" in stored) {
    return {
      ...stored,
      video: { ...stored.video, videoData: Buffer.from(stored.video.videoData, "base64") },
    };
  }
  return {
    ...stored,
    images: stored.images.map((image) => ({
      ...image,
      imageData: Buffer.from(image.imageData, "base64"),
    })),
  };
}

export async function saveDelivery(task: ClaimedTaskExecutionPayload, delivery: Delivery) {
  if (!fitsCheckpoint(delivery)) return false;
  const encoded = encode(delivery);
  const now = new Date();
  try {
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
        inputFingerprint: createHash("sha256")
          .update(JSON.stringify(task.requestPayload))
          .digest("hex"),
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
