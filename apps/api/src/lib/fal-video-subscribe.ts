import { downloadFalFile, withRetry } from "./fal-ai-utils";
import type { GenerateVideoResult } from "./generation-types";
import { getFalClient } from "./media-byok-context";

const VIDEO_GENERATE_TIMEOUT_MS = 1_200_000; // 20 minutes — fal video tasks frequently exceed 10min

type FalVideoData = { video: { url: string; content_type?: string; file_size?: number } };
type FalVideoResult = { data: FalVideoData; requestId: string };

function notifyProviderRequestId(
  callback: ((requestId: string) => void) | undefined,
  requestId: string | undefined,
) {
  if (!requestId) return;
  callback?.(requestId);
}

export async function subscribeFalVideo(
  modelId: string,
  falEndpoint: string,
  input: Record<string, unknown>,
  label: string,
  onProviderRequestId?: (requestId: string) => void,
): Promise<FalVideoResult> {
  const fal = getFalClient();
  const result = await withRetry(
    () =>
      fal.subscribe(falEndpoint, {
        input,
        timeout: VIDEO_GENERATE_TIMEOUT_MS,
        logs: true,
        onEnqueue: onProviderRequestId,
        onQueueUpdate: (update) => {
          if (update.status === "IN_PROGRESS") {
            for (const log of update.logs || []) {
              console.log(`[fal.ai] ${modelId}:`, log.message);
            }
          }
        },
      }),
    label,
  );
  notifyProviderRequestId(onProviderRequestId, result.requestId);

  return { data: result.data as FalVideoData, requestId: result.requestId };
}

export async function downloadFalVideoResult(
  data: Partial<FalVideoData>,
  modelId: string,
  startTime: number,
  operation: "generation" | "edit",
  providerRequestId?: string,
): Promise<GenerateVideoResult> {
  if (!data.video?.url) {
    throw new Error("No video returned from fal.ai");
  }

  const response = await downloadFalFile(data.video.url, `video:${modelId}`);
  if (!response.ok) {
    throw new Error(`Failed to download fal.ai video: ${response.status}`);
  }
  const videoData = Buffer.from(await response.arrayBuffer());

  const durationMs = Date.now() - startTime;
  console.log(`[fal.ai] Video ${operation} complete`, {
    model: modelId,
    operation,
    durationMs,
    videoSizeBytes: videoData.length,
  });

  return {
    videoData,
    mimeType: data.video.content_type || "video/mp4",
    durationMs,
    providerRequestId,
  };
}
