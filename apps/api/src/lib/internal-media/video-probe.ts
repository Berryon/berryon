import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const FFPROBE_BINARY = process.platform === "darwin" ? "ffprobe" : "/usr/bin/ffprobe";

export function resolveFfprobeBinary(sourceEnv: NodeJS.ProcessEnv = process.env): string {
  const configured = sourceEnv.FFPROBE_PATH?.trim();
  if (configured) return configured;
  for (const candidate of [
    "/usr/bin/ffprobe",
    "/opt/homebrew/bin/ffprobe",
    "/usr/local/bin/ffprobe",
  ]) {
    if (existsSync(candidate)) return candidate;
  }
  return process.platform === "win32" ? "ffprobe.exe" : FFPROBE_BINARY;
}
const MAX_PROBE_OUTPUT_BYTES = 64 * 1024;

export type VideoProbeMetadata = {
  width: number;
  height: number;
  duration?: number;
};

export type VideoProbe = (filePath: string, timeoutMs: number) => Promise<VideoProbeMetadata>;

export class VideoProbeTimeoutError extends Error {
  readonly status = 504;

  constructor() {
    super("video metadata probe timed out");
    this.name = "VideoProbeTimeoutError";
  }
}

type FfprobePayload = {
  streams?: Array<{ width?: unknown; height?: unknown }>;
  format?: { duration?: unknown };
};

function runFfprobe(
  filePath: string,
  timeoutMs: number,
  format?: "mov" | "matroska",
): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      resolveFfprobeBinary(),
      [
        "-v",
        "error",
        ...(format ? ["-protocol_whitelist", "file", "-f", format] : []),
        "-select_streams",
        format ? "V:0" : "v:0",
        "-show_entries",
        "stream=width,height:format=duration",
        "-of",
        "json",
        filePath,
      ],
      {
        encoding: "utf8",
        maxBuffer: MAX_PROBE_OUTPUT_BYTES,
        shell: false,
        timeout: timeoutMs,
      },
      (error, stdout) => {
        if (error) {
          if (error.code === "ETIMEDOUT" || error.signal === "SIGTERM" || error.killed) {
            reject(new VideoProbeTimeoutError());
            return;
          }
          reject(new Error("video metadata probe failed"));
          return;
        }
        resolve(String(stdout));
      },
    );
  });
}

function positiveDimension(value: unknown): number | undefined {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function parseFfprobeOutput(value: string): VideoProbeMetadata {
  let payload: FfprobePayload;
  try {
    payload = JSON.parse(value) as FfprobePayload;
  } catch {
    throw new Error("video metadata probe returned invalid JSON");
  }

  const stream = payload.streams?.[0];
  const width = positiveDimension(stream?.width);
  const height = positiveDimension(stream?.height);
  if (width === undefined || height === undefined) {
    throw new Error("video metadata probe returned no dimensions");
  }

  const rawDuration = payload.format?.duration;
  const duration =
    rawDuration === undefined || rawDuration === "N/A" ? undefined : Number(rawDuration);
  return {
    width,
    height,
    ...(duration !== undefined && Number.isFinite(duration) && duration >= 0 ? { duration } : {}),
  };
}

export const probeVideoFile: VideoProbe = async (filePath, timeoutMs) =>
  parseFfprobeOutput(await runFfprobe(filePath, timeoutMs));

export async function probeVideoBytes(
  bytes: Uint8Array,
  timeoutMs: number,
  probe: VideoProbe = probeVideoFile,
): Promise<VideoProbeMetadata> {
  const directory = await mkdtemp(join(tmpdir(), "berryon-video-"));
  const filePath = join(directory, "source-media");
  try {
    await writeFile(filePath, bytes, { mode: 0o600 });
    return await probe(filePath, timeoutMs);
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
}

export function probeUploadedVideo(bytes: Uint8Array, format: "mov" | "matroska") {
  return probeVideoBytes(bytes, 5_000, async (path, timeout) =>
    parseFfprobeOutput(await runFfprobe(path, timeout, format)),
  );
}
