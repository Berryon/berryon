import { randomUUID } from "node:crypto";
import { prepareImage } from "@repo/media-processor/image-processing";
import { compositeLogo } from "@repo/media-processor/logo-composition";
import { type GenerationTaskMetadata, MAX_UPLOAD_SIZE } from "@repo/shared";
import { and, eq } from "drizzle-orm";
import { db } from "../db";
import { aiImages, generationTasks } from "../db/schema";
import { resolveOutputModerationFailure } from "./generation-output-moderation";
import type { GenerateImageTaskRequest } from "./generation-task-pricing";
import { GenerationTaskSubmissionError } from "./generation-task-service-helpers";
import { assertMediaResourceAccess, mediaResourceKey } from "./media-resource-access";
import { deleteFromR2, readR2Bytes, uploadToR2 } from "./r2";

export async function composeExistingImage(input: {
  baseUrl: string;
  exactLogo: NonNullable<GenerationTaskMetadata["exactLogo"]>;
  userId: string;
  projectId: string;
  idempotencyKey: string;
  request: GenerateImageTaskRequest;
  metadata: GenerationTaskMetadata;
}) {
  const { baseUrl, exactLogo, userId, projectId, idempotencyKey } = input;
  const findTask = () =>
    db.query.generationTasks.findFirst({
      columns: { id: true, status: true, results: true },
      where: and(
        eq(generationTasks.userId, userId),
        eq(generationTasks.projectId, projectId),
        eq(generationTasks.idempotencyKey, idempotencyKey),
      ),
    });
  await assertMediaResourceAccess(userId, [baseUrl, exactLogo.logoUrl]);
  const previous = await findTask();
  if (previous) return previous;
  const [base, logo] = await Promise.all([
    readR2Bytes(mediaResourceKey(baseUrl), 96 * 1024 * 1024),
    readR2Bytes(mediaResourceKey(exactLogo.logoUrl), MAX_UPLOAD_SIZE),
  ]);
  const clean = await prepareImage(base, { format: "preserve" });
  const { data, info, mimeType } = await compositeLogo(clean.data, logo, exactLogo);
  const blocked = await resolveOutputModerationFailure(
    [{ imageData: clean.data }, { imageData: data }],
    { requireVerdict: true },
  );
  if (blocked)
    throw new GenerationTaskSubmissionError(
      blocked.errorMessage,
      blocked.errorCode === "GENERATION_OUTPUT_MODERATION_UNAVAILABLE" ? 503 : 400,
      blocked.errorCode,
    );
  const id = randomUUID();
  const key = `generation-results/${id}/composition/0`;
  // A later placement remains editable even if its source task is hidden or its legacy base expires.
  const baseKey = `generation-results/${id}/composition-logo/0`;
  let retainedBase: string;
  let uploaded: Awaited<ReturnType<typeof uploadToR2>>;
  try {
    retainedBase = (
      await uploadToR2({ key: baseKey, data: clean.data, contentType: clean.mimeType })
    ).url;
    uploaded = await uploadToR2({ key, data, contentType: mimeType });
  } catch (error) {
    await Promise.allSettled([baseKey, key].map(deleteFromR2));
    throw error;
  }
  // A racing replay owns a distinct blob. Only the winning transaction publishes its image.
  const persist = () =>
    db.transaction(async (tx) => {
      const [row] = await tx
        .insert(generationTasks)
        .values({
          id,
          projectId,
          userId,
          idempotencyKey,
          type: "image_generate",
          source: "agent",
          status: "succeeded",
          provider: "berryon",
          providerModel: "logo-composite",
          creditsReservationStatus: "consumed",
          requestPayload: {
            operation: "generate",
            metadata: input.metadata,
            payload: { ...input.request, referenceImages: [baseUrl], numberOfImages: 1 },
          },
          finishedAt: new Date(),
        })
        .onConflictDoNothing()
        .returning({ id: generationTasks.id, status: generationTasks.status });
      if (!row) return;
      const [image] = await tx
        .insert(aiImages)
        .values({
          projectId,
          userId,
          r2Key: key,
          r2Url: uploaded.url,
          source: "ai",
          model: "logo-composite",
          prompt: input.request.prompt,
          width: info.width,
          height: info.height,
          fileSize: info.size,
          mimeType,
          creditsUsed: 0,
        })
        .returning({ id: aiImages.id });
      const results = [
        {
          mediaId: image.id,
          url: uploaded.url,
          key,
          mediaType: "image" as const,
          width: info.width,
          height: info.height,
          compositionBaseUrl: retainedBase,
        },
      ];
      await tx
        .update(generationTasks)
        .set({
          results,
          resultImageId: image.id,
          resultImageIds: [image.id],
          resultUrls: [uploaded.url],
        })
        .where(eq(generationTasks.id, id));
      return { ...row, results };
    });
  let failure: unknown;
  try {
    const task = await persist();
    if (task) return task;
  } catch (error) {
    failure = error;
  }
  // An interrupted commit may actually have published the file. Read before cleanup.
  const winner = await findTask();
  if (winner?.id !== id) await Promise.all([baseKey, key].map(deleteFromR2));
  if (!winner && failure) throw failure;
  if (!winner) throw new Error("Composition replay is unavailable");
  return winner;
}
