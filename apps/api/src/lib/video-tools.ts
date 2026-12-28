import {
  MAX_BUFFERED_VIDEO_REFERENCE_SIZE,
  referenceMediaMatchesDeclaredType,
  VIDEO_UPSCALE_MODEL,
  type VideoToolInput,
} from "@repo/shared";
import { GenerationTaskSubmissionError } from "./generation-task-service-helpers";
import { probeToolVideo } from "./internal-media/video-probe";
import { mediaResourceKey } from "./media-resource-access";
import { pinMuseMedia } from "./muse-reference-assets";
import { readR2Bytes } from "./r2";

function invalid(): never {
  throw new GenerationTaskSubmissionError(
    "Use an H.264 or H.265 MP4/MOV up to 45 seconds and 50 MiB. Reopen the tool if the clip changed.",
    400,
    "INVALID_VIDEO_PARAMETERS",
  );
}

export async function inspectToolClip(videoUrl: string) {
  const bytes = await readR2Bytes(
    mediaResourceKey(videoUrl),
    MAX_BUFFERED_VIDEO_REFERENCE_SIZE,
  ).catch(invalid);
  if (!referenceMediaMatchesDeclaredType(bytes, "video/mp4")) invalid();
  const mov = bytes.toString("ascii", 8, 12) === "qt  ";
  const { width, height, duration, frames, codec, fps, audioCodec } =
    await probeToolVideo(bytes).catch(invalid);
  if (
    !duration ||
    duration <= 0 ||
    duration > 45 ||
    !frames ||
    !fps ||
    fps <= 0 ||
    fps > 60.001 ||
    !codec ||
    !["h264", "hevc"].includes(codec)
  )
    invalid();
  const short = Math.min(width, height),
    long = Math.max(width, height);
  const happyWan =
    duration >= 2 &&
    short >= 240 &&
    long <= 4096 &&
    long <= 8 * short &&
    fps >= 23.976 &&
    (!audioCodec || ["aac", "mp3"].includes(audioCodec) || (mov && audioCodec.startsWith("pcm_")));
  const factors = ([2, 3, 4] as const).filter(
    (f) => long * f <= 4096 && short * f <= 2160 && (width * f) % 2 === 0 && (height * f) % 2 === 0,
  );
  return {
    bytes,
    mov,
    happyWan,
    factors,
    source: { videoUrl, inputWidth: width, inputHeight: height, inputDuration: duration, frames },
  };
}

export function videoToolChoices(
  clip: Awaited<ReturnType<typeof inspectToolClip>>,
  projectId: string,
  tool: VideoToolInput["tool"],
): VideoToolInput[] {
  const base = { ...clip.source, projectId };
  if (tool === "upscale")
    return clip.factors.map((factor) => ({
      ...base,
      model: VIDEO_UPSCALE_MODEL,
      tool,
      factor,
      resolution: `${factor}x`,
      prompt: `Upscale ${factor}×`,
    }));
  if (!clip.happyWan) return [];
  const common = { ...base, model: "happywan" as const, resolution: "720p" as const };
  if (tool === "edit") return [{ ...common, tool, prompt: "" }];
  return [2, 3, 5, 8, 10, 15, 20, 30, 45].map((seconds) => ({
    ...common,
    tool,
    seconds,
    prompt: "Continue naturally.",
  }));
}

export async function pinToolClip(userId: string, input: VideoToolInput) {
  const clip = await inspectToolClip(input.videoUrl);
  const { source } = clip;
  if (
    source.inputWidth !== input.inputWidth ||
    source.inputHeight !== input.inputHeight ||
    source.frames !== input.frames ||
    source.inputDuration !== input.inputDuration
  )
    invalid();
  if (
    input.tool === "upscale"
      ? !clip.factors.includes(input.factor) || input.resolution !== `${input.factor}x`
      : !clip.happyWan
  )
    invalid();
  return pinMuseMedia(
    userId,
    clip.bytes,
    clip.mov ? "mov" : "mp4",
    clip.mov ? "video/quicktime" : "video/mp4",
  );
}
