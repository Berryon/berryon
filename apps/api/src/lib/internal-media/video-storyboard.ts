import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { resolveFfmpegBinary } from "./video-cover";
import { probeUploadedVideo } from "./video-probe";

const TIMEOUT_MS = 20_000;
export const VIDEO_STORYBOARD_FRAMES = 4;

const run = promisify(execFile);

function videoContainer(bytes: Uint8Array): "mov" | "matroska" {
  const isMatroska = [0x1a, 0x45, 0xdf, 0xa3].every((byte, index) => bytes[index] === byte);
  return isMatroska ? "matroska" : "mov";
}

export async function renderVideoStoryboard(
  bytes: Uint8Array,
  signal?: AbortSignal,
): Promise<Buffer> {
  const container = videoContainer(bytes);
  const { width, height, duration } = await probeUploadedVideo(bytes, container);
  if (!duration) throw new Error("Video has no duration");
  const binary = resolveFfmpegBinary();
  if (!binary) throw new Error("FFmpeg is unavailable");
  const directory = await mkdtemp(join(tmpdir(), "berryon-storyboard-"));
  const input = join(directory, "source-media");
  const output = join(directory, "storyboard.jpg");
  const layout =
    width >= height
      ? { scale: "scale=640:-2", tile: `tile=2x${VIDEO_STORYBOARD_FRAMES / 2}` }
      : { scale: "scale=360:-2", tile: `tile=${VIDEO_STORYBOARD_FRAMES}x1` };
  try {
    await writeFile(input, bytes, { mode: 0o600 });
    await run(
      binary,
      [
        ...["-v", "error", "-protocol_whitelist", "file", "-f", container, "-i", input, "-an"],
        "-vf",
        `fps=${VIDEO_STORYBOARD_FRAMES}/${duration},${layout.scale},${layout.tile}:color=white`,
        ...["-frames:v", "1", "-q:v", "4", output],
      ],
      { timeout: TIMEOUT_MS, signal },
    );
    return await readFile(output);
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
}
