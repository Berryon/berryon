import { prepareImage } from "@repo/media-processor/image-processing";
import { appLogger } from "./logger";
import { assertMediaResourceAccess, mediaResourceKey } from "./media-resource-access";
import { readR2Bytes } from "./r2";

const MAX_AGENT_IMAGE_SOURCE_BYTES = 50 * 1024 * 1024;
const MAX_AGENT_INLINE_IMAGE_BYTES = 32 * 1024 * 1024;
const imageLogger = appLogger.child({ component: "agent-image-resolver" });
type ResolutionStage = "authorize" | "read" | "prepare" | "encode";

export async function resolveAgentImageDataUrl(
  userId: string,
  url: string,
  signal?: AbortSignal,
  requestId?: string,
): Promise<string> {
  const startedAt = performance.now();
  const stageDurationsMs: Partial<Record<ResolutionStage, number>> = {};
  let stage: ResolutionStage = "authorize";
  let stageStartedAt = startedAt;
  let sourceBytes: number | undefined;
  let preparedBytes: number | undefined;
  let reason: string | undefined;
  const advanceStage = (next: ResolutionStage) => {
    stageDurationsMs[stage] = Math.round(performance.now() - stageStartedAt);
    stageStartedAt = performance.now();
    return next;
  };
  try {
    signal?.throwIfAborted();
    await assertMediaResourceAccess(userId, [url]);
    signal?.throwIfAborted();
    stage = advanceStage("read");
    const bytes = await readR2Bytes(mediaResourceKey(url), MAX_AGENT_IMAGE_SOURCE_BYTES, signal);
    sourceBytes = bytes.length;
    signal?.throwIfAborted();
    stage = advanceStage("prepare");
    const image = await prepareImage(bytes, { resizeMaxDimension: 2560 });
    preparedBytes = image.data.length;
    signal?.throwIfAborted();
    if (preparedBytes > MAX_AGENT_INLINE_IMAGE_BYTES) {
      reason = "size_bound";
      throw new Error("Prepared image exceeds size limit");
    }
    stage = advanceStage("encode");
    return `data:${image.mimeType};base64,${image.data.toString("base64")}`;
  } catch (error) {
    if (signal?.aborted || (error instanceof Error && error.name === "AbortError")) {
      reason = "aborted";
    } else if (stage === "read" && error instanceof Error && error.name === "TimeoutError") {
      reason = "read_timeout";
    } else if (error instanceof Error && error.message === "Uploaded image exceeds size limit") {
      reason = "size_bound";
    } else if (!reason) {
      reason = { authorize: "access", read: "read", prepare: "decode", encode: "encode" }[stage];
    }
    throw error;
  } finally {
    stageDurationsMs[stage] = Math.round(performance.now() - stageStartedAt);
    const details = {
      requestId,
      stage,
      reason,
      sourceBytes,
      preparedBytes,
      durationMs: Math.round(performance.now() - startedAt),
      stageDurationsMs,
    };
    if (reason) imageLogger.warn(details, "Agent image resolution failed");
    else imageLogger.info(details, "Agent image resolved");
  }
}
