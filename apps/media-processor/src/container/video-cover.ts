import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

const FFMPEG_BINARY = "/usr/bin/ffmpeg";
const COVER_WIDTH = 960;
const COVER_QUALITY = 80;
const MIN_TIME_SECONDS = 0.5;
const MAX_STDERR_BYTES = 1024 * 1024;

export type VideoCoverFrame = {
  data: Buffer;
  width: number;
  height: number;
  mimeType: "image/webp";
};

/**
 * Pick a representative frame: skip the first half second (fades/black frames) and sample about
 * ten percent into the clip. Falls back to the start for very short videos.
 */
export function videoCoverTimestamp(duration?: number): number {
  if (duration === undefined || !Number.isFinite(duration) || duration <= 0) {
    return MIN_TIME_SECONDS;
  }
  const target = Math.min(
    Math.max(MIN_TIME_SECONDS, duration * 0.1),
    Math.max(MIN_TIME_SECONDS, duration - 0.1),
  );
  return Number(target.toFixed(3));
}

function runFfmpeg(input: string, output: string, time: number, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      FFMPEG_BINARY,
      [
        "-v",
        "error",
        "-ss",
        String(time),
        "-i",
        input,
        "-frames:v",
        "1",
        "-an",
        "-f",
        "image2",
        output,
      ],
      { timeout: timeoutMs, maxBuffer: MAX_STDERR_BYTES },
      (error) => {
        if (error) reject(error);
        else resolve();
      },
    );
  });
}

async function extractFrame(input: string, time: number, timeoutMs: number): Promise<Buffer> {
  const directory = await mkdtemp(join(tmpdir(), "berryon-cover-"));
  const framePath = join(directory, "frame.png");
  try {
    try {
      await runFfmpeg(input, framePath, time, timeoutMs);
    } catch (error) {
      if (time === 0) throw error;
      // A timestamp past a short clip produces no frame; the first frame always exists.
      await runFfmpeg(input, framePath, 0, timeoutMs);
    }
    return await readFile(framePath);
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
}

/**
 * Render a WebP cover for a video. Returns null when ffmpeg is unavailable or the frame cannot
 * be decoded: cover generation must never block video materialization.
 */
export async function renderVideoCoverFrame(
  bytes: Uint8Array,
  duration: number | undefined,
  timeoutMs: number,
): Promise<VideoCoverFrame | null> {
  if (!existsSync(FFMPEG_BINARY)) return null;
  const directory = await mkdtemp(join(tmpdir(), "berryon-cover-source-"));
  const inputPath = join(directory, "source-media");
  try {
    await writeFile(inputPath, bytes, { mode: 0o600 });
    const png = await extractFrame(inputPath, videoCoverTimestamp(duration), timeoutMs);
    const webp = await sharp(png)
      .rotate()
      .resize({
        width: COVER_WIDTH,
        height: COVER_WIDTH,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: COVER_QUALITY })
      .toBuffer({ resolveWithObject: true });
    return {
      data: webp.data,
      width: webp.info.width,
      height: webp.info.height,
      mimeType: "image/webp",
    };
  } catch {
    return null;
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
}
