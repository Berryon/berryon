import path from "node:path";
import {
  extractImageTaskPayload,
  extractVideoEditTaskPayload,
  extractVideoTaskPayload,
  MAX_VIDEO_UPLOAD_SIZE,
} from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import sharp from "sharp";
import { db } from "../db";
import { desktopTaskRoutes as routes, generationTasks as tasks } from "../db/schema";
import type { TaskExecutionResult } from "../worker/execute-task";
import { reconcileAgentGenerationTaskOutcomeTx } from "./agent-generation-task-outcome";
import {
  type CloudOutput,
  cloudError,
  DesktopCloudError,
  desktopClient,
  secureCloudUrl,
} from "./desktop-cloud-client";
import { reportDesktopBalanceSpent } from "./desktop-cloud-session";
import { readGeneratedVideoDimensions } from "./generated-video-dimensions";
import {
  finalizeGenerationTaskFailure,
  finalizeGenerationTaskSuccess,
  publishLocalTaskEvents,
} from "./generation-task-finalization";
import {
  getRetryCapability,
  guidingImageReferences,
  taskResourceReferences,
} from "./generation-task-media-inputs";
import type { ClaimedGenerationTask } from "./generation-task-repository";
import { finishInputUpload, inputUpload, setInputUploadPercent } from "./input-upload-progress";
import { inferMimeFromPath, localHead, localReadBytes, localUpload } from "./local-storage";
import { mediaResourceKey } from "./media-resource-access";
import { shrinkReferenceImage } from "./reference-image-shrink";

function fence(task: ClaimedGenerationTask) {
  return and(
    eq(tasks.id, task.id),
    eq(tasks.status, "running"),
    eq(tasks.attemptCount, task.attemptCount),
  );
}
async function cancel(task: ClaimedGenerationTask): Promise<TaskExecutionResult> {
  finishInputUpload(task);
  const changed = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(tasks)
      .set({
        status: "cancelled",
        finishedAt: new Date(),
        updatedAt: new Date(),
        reservationStatus: "refunded",
        chargedMicroUsd: 0,
      })
      .where(fence(task))
      .returning();
    if (row) await reconcileAgentGenerationTaskOutcomeTx(tx, task.id);
    return row;
  });
  if (changed) publishLocalTaskEvents(task, "cancelled");
  return { status: "deferred" };
}
async function stage(
  task: ClaimedGenerationTask,
  client: ReturnType<typeof desktopClient>,
  signal?: AbortSignal,
) {
  const tagged =
    task.type === "image_generate"
      ? extractImageTaskPayload(task.requestPayload)
      : task.type === "video_edit"
        ? extractVideoEditTaskPayload(task.requestPayload)
        : extractVideoTaskPayload(task.requestPayload);
  const references = [...new Set(taskResourceReferences(task))];
  const shrinkable = new Set(guidingImageReferences(task));
  if (references.length > 0) setInputUploadPercent(task, inputUpload(task.id).percent);
  const { urls } = inputUpload(task.id);
  for (const [index, url] of references.entries()) {
    if (urls.has(url)) continue;
    const key = mediaResourceKey(url);
    const bytes = await localReadBytes(key, MAX_VIDEO_UPLOAD_SIZE, signal).catch(() => {
      signal?.throwIfAborted();
      throw new DesktopCloudError("GENERATION_INPUT_REUPLOAD_REQUIRED", 422);
    });
    const small = shrinkable.has(url) ? await shrinkReferenceImage(bytes) : null;
    const mime = small?.mimeType ?? (await localHead(key))?.contentType ?? inferMimeFromPath(key);
    const report = (fraction: number) =>
      setInputUploadPercent(task, ((index + fraction) / references.length) * 100);
    urls.set(
      url,
      await client.upload(
        small?.data ?? bytes,
        mime,
        small ? "reference" : path.basename(key),
        report,
      ),
    );
    inputUpload(task.id).failures = 0;
  }
  const request = { ...tagged.payload };
  if ("projectId" in request) Reflect.deleteProperty(request, "projectId");
  const exactLogo = tagged.metadata?.exactLogo;
  const body = {
    type: getRetryCapability(task).taskType,
    request,
    ...(exactLogo ? { metadata: { exactLogo } } : {}),
  };
  return JSON.parse(
    JSON.stringify(body, (_k, v) => (typeof v === "string" ? (urls.get(v) ?? v) : v)),
  ) as typeof body;
}
const UPLOAD_RETRY_MS = [10_000, 30_000, 60_000];
const CANCEL_CHECK_MS = 2000;
async function stageUntilCancelled(
  task: ClaimedGenerationTask,
  accountId: string | null,
  signal?: AbortSignal,
) {
  const cancelled = new AbortController();
  const timer = setInterval(async () => {
    const rows = await db
      .select({ requestedAt: tasks.cancellationRequestedAt })
      .from(tasks)
      .where(eq(tasks.id, task.id))
      .catch(() => []);
    if (rows[0]?.requestedAt) cancelled.abort();
  }, CANCEL_CHECK_MS);
  const either = signal ? AbortSignal.any([signal, cancelled.signal]) : cancelled.signal;
  try {
    return await stage(task, desktopClient(accountId, either), either);
  } catch (error) {
    if (signal?.aborted || !cancelled.signal.aborted) throw error;
    return null;
  } finally {
    clearInterval(timer);
  }
}
const MISSING_OUTPUT_RETRY_MS = 60 * 60_000;
const extensions = new Map([
  ["image/jpeg", "jpg"],
  ["image/gif", "gif"],
  ["image/webp", "webp"],
  ["image/png", "png"],
  ["image/svg+xml", "svg"],
  ["video/mp4", "mp4"],
  ["video/webm", "webm"],
]);
async function download(
  task: ClaimedGenerationTask,
  output: CloudOutput,
  index: string,
  signal?: AbortSignal,
) {
  const timeout = AbortSignal.timeout(180000);
  const url = secureCloudUrl(output.url);
  if (
    /(^|\.)(fal\.ai|fal\.run|fal\.media|apimart\.ai|replicate\.com|replicate\.delivery|openai\.com|anthropic\.com|deepseek\.com)$/.test(
      url.hostname,
    )
  )
    throw new DesktopCloudError("CLOUD_OUTPUT_INVALID", 422);
  const response = await fetch(url, {
    redirect: "error",
    credentials: "omit",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if ([403, 404, 410].includes(response.status)) {
    const retry = Date.now() - task.createdAt.getTime() < MISSING_OUTPUT_RETRY_MS;
    throw new DesktopCloudError("CLOUD_OUTPUT_EXPIRED", 422, retry);
  }
  if (!response.ok || !response.body) throw new DesktopCloudError("CLOUD_UNREACHABLE", 503, true);
  const mimeType = output.mimeType ?? response.headers.get("content-type")?.split(";")[0] ?? "";
  const ext = extensions.get(mimeType);
  const image = task.type === "image_generate";
  if (!ext || image !== mimeType.startsWith("image/"))
    throw new DesktopCloudError("CLOUD_OUTPUT_INVALID", 422);
  const parts: Buffer[] = [];
  let fileSize = 0;
  for await (const chunk of response.body) {
    fileSize += chunk.length;
    if (fileSize > 512 * 1024 * 1024) throw new DesktopCloudError("CLOUD_OUTPUT_INVALID", 422);
    parts.push(Buffer.from(chunk));
  }
  if (!fileSize) throw new DesktopCloudError("CLOUD_OUTPUT_INVALID", 422);
  const data = Buffer.concat(parts);
  const dimensions =
    output.width && output.height
      ? output
      : image
        ? await sharp(data)
            .metadata()
            .catch(() => undefined)
        : readGeneratedVideoDimensions(data);
  if (!dimensions?.width || !dimensions.height)
    throw new DesktopCloudError("CLOUD_OUTPUT_INVALID", 422);
  const prefix = task.projectId
    ? `projects/${task.projectId}`
    : image
      ? `users/${task.userId}/marketing-tools/${task.id}`
      : `users/${task.userId}`;
  const key = `${prefix}/${image ? "images" : "videos"}/${task.id}-${index}.${ext}`;
  const uploaded = await localUpload({
    key,
    data,
    contentType: mimeType,
    metadata: { userId: task.userId, ...(task.projectId ? { projectId: task.projectId } : {}) },
  });
  return {
    r2Key: key,
    r2Url: uploaded.url,
    width: dimensions.width,
    height: dimensions.height,
    mimeType,
    fileSize,
    layerMetadata: output.layerMetadata,
    duration: output.duration ?? null,
    resolution: output.resolution ?? null,
  };
}
const wait = (retryAfterMs: number): TaskExecutionResult => ({
  status: "retryable",
  polling: true,
  retryAfterMs,
});
export async function runDesktopCloudTask(
  task: ClaimedGenerationTask,
  signal?: AbortSignal,
): Promise<TaskExecutionResult> {
  const started = Date.now();
  try {
    const [route] = await db.select().from(routes).where(eq(routes.taskId, task.id));
    if (route?.aiSource !== "cloud") throw new DesktopCloudError("CLOUD_FEATURE_UNAVAILABLE");
    if (task.cancellationRequestedAt && !route.cloudTaskId && !route.submission)
      return cancel(task);
    const client = desktopClient(route.accountId, signal);
    let id = route.cloudTaskId;
    if (!id) {
      if (route.approvedMicroUsd === null) throw new DesktopCloudError("PRICE_CHANGED", 409);
      let submission = route.submission;
      if (!submission) {
        try {
          submission = await stageUntilCancelled(task, route.accountId, signal);
        } catch (error) {
          const offline = error instanceof DesktopCloudError && error.code === "CLOUD_UNREACHABLE";
          if (!offline) finishInputUpload(task);
          if (signal?.aborted || !offline) throw error;
          const retryAfterMs = UPLOAD_RETRY_MS[inputUpload(task.id).failures++];
          if (retryAfterMs) return wait(retryAfterMs);
          throw new DesktopCloudError("CLOUD_UPLOAD_FAILED", 422);
        }
        if (!submission) return cancel(task);
        finishInputUpload(task);
        const staged = await db.transaction(async (tx) => {
          const [active] = await tx.select().from(tasks).where(fence(task)).for("update");
          if (!active || active.cancellationRequestedAt) return false;
          await tx
            .update(routes)
            .set({ submission })
            .where(and(eq(routes.taskId, task.id), isNull(routes.submission)));
          return true;
        });
        if (!staged) return cancel(task);
      }
      let remote: Awaited<ReturnType<typeof client.submit>>;
      try {
        remote = await client.submit(
          { ...submission, approvedMicroUsd: route.approvedMicroUsd },
          `desktop:${task.id}:${route.attempt}`,
        );
      } catch (error) {
        const uploadsExpired =
          error instanceof DesktopCloudError && error.code === "GENERATION_INPUT_REUPLOAD_REQUIRED";
        if (!uploadsExpired || !route.submission) throw error;
        await db.update(routes).set({ submission: null }).where(eq(routes.taskId, task.id));
        return wait(0);
      }
      id = remote.id;
      await db
        .update(routes)
        .set({ cloudTaskId: id, submission: null })
        .where(eq(routes.taskId, task.id));
    }
    const [active] = await db.select().from(tasks).where(fence(task));
    if (!active) return { status: "deferred" };
    if (active.cancellationRequestedAt) {
      try {
        await client.cancel(id);
      } catch (error) {
        if (!(error instanceof DesktopCloudError) || error.transient) throw error;
      }
    }
    const result = await client.status(id);
    desktopClient(route.accountId);
    if (result.status === "cancelled") return cancel(task);
    if (result.status === "failed")
      throw new DesktopCloudError(cloudError(result.errorCode ?? "GENERATION_FAILED").code, 422);
    if (result.status !== "succeeded") return wait(task.type === "image_generate" ? 4000 : 10000);
    const outputs = result.results ?? result.outputs;
    if (!outputs?.length) throw new DesktopCloudError("CLOUD_OUTPUT_EXPIRED", 422);
    const images = [];
    for (const [i, output] of outputs.entries()) {
      const asset = await download(task, output, String(i), signal);
      const base = output.compositionBaseUrl
        ? await download(task, { url: output.compositionBaseUrl }, `base-${i}`, signal)
        : null;
      images.push({ ...asset, compositionBaseUrl: base?.r2Url });
    }
    desktopClient(route.accountId);
    const durationMs = Date.now() - started;
    await finalizeGenerationTaskSuccess(
      task,
      task.type === "image_generate" ? { images, durationMs } : { video: images[0], durationMs },
    );
    if (result.chargedMicroUsd != null)
      await db
        .update(tasks)
        .set({ chargedMicroUsd: result.chargedMicroUsd })
        .where(eq(tasks.id, task.id));
    reportDesktopBalanceSpent();
    return { status: "succeeded" };
  } catch (error) {
    if (signal?.aborted || !(error instanceof DesktopCloudError) || error.transient)
      return wait(10000);
    finishInputUpload(task);
    const failure = {
      errorCode: error.code,
      errorMessage: error.message,
      durationMs: Date.now() - started,
    };
    await finalizeGenerationTaskFailure(task, failure);
    return { status: "failed", ...failure };
  }
}
