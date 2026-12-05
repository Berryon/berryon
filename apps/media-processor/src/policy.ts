import type { MaterializeOutput } from "./contracts.js";

export const RESULT_KEY_PREFIX = "generation-results";
// Tall Kling long images can exceed 50 MB (a 2K sample was 63.9 MB). 96 MiB
// covers that sample with room for a taller page without buffering an unbounded file.
export const DEFAULT_MAX_DOWNLOAD_BYTES = 96 * 1024 * 1024;
export const DEFAULT_MAX_OUTPUT_BYTES = 96 * 1024 * 1024;
export const DEFAULT_DOWNLOAD_TIMEOUT_MS = 120_000;
export const DEFAULT_VIDEO_PROBE_TIMEOUT_MS = 10_000;
export const MAX_REDIRECTS = 3;
export const MAX_CONTROL_BODY_BYTES = 256 * 1024;

export type MediaRuntimeConfig = {
  sourceHosts: string[];
  maxDownloadBytes: number;
  maxOutputBytes: number;
  downloadTimeoutMs: number;
  videoProbeTimeoutMs: number;
  r2Host: string;
};

export type MediaConfigEnv = {
  MEDIA_SOURCE_ALLOWLIST?: string;
  MEDIA_MAX_DOWNLOAD_BYTES?: string;
  MEDIA_MAX_OUTPUT_BYTES?: string;
  MEDIA_DOWNLOAD_TIMEOUT_MS?: string;
  MEDIA_VIDEO_PROBE_TIMEOUT_MS?: string;
  MEDIA_R2_HOST?: string;
};

function boundedInteger(value: string | undefined, fallback: number, minimum: number): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum) return fallback;
  return parsed;
}

export function parseHostAllowlist(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
}

export function createRuntimeConfig(env: MediaConfigEnv): MediaRuntimeConfig {
  const sourceHosts = parseHostAllowlist(env.MEDIA_SOURCE_ALLOWLIST);
  if (sourceHosts.length === 0) throw new Error("MEDIA_SOURCE_ALLOWLIST must not be empty");

  return {
    sourceHosts,
    maxDownloadBytes: boundedInteger(env.MEDIA_MAX_DOWNLOAD_BYTES, DEFAULT_MAX_DOWNLOAD_BYTES, 1),
    maxOutputBytes: boundedInteger(env.MEDIA_MAX_OUTPUT_BYTES, DEFAULT_MAX_OUTPUT_BYTES, 1),
    downloadTimeoutMs: boundedInteger(
      env.MEDIA_DOWNLOAD_TIMEOUT_MS,
      DEFAULT_DOWNLOAD_TIMEOUT_MS,
      100,
    ),
    videoProbeTimeoutMs: boundedInteger(
      env.MEDIA_VIDEO_PROBE_TIMEOUT_MS,
      DEFAULT_VIDEO_PROBE_TIMEOUT_MS,
      100,
    ),
    r2Host: env.MEDIA_R2_HOST?.trim() || "media.r2",
  };
}

export function createResultKey(
  taskId: string,
  attemptId: string,
  index: number,
  purpose: "result" | "input" = "result",
): string {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(taskId)) throw new Error("invalid task id");
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(attemptId)) throw new Error("invalid attempt id");
  if (!Number.isInteger(index) || index < 0 || index > 9999)
    throw new Error("invalid output index");
  return `${purpose === "input" ? "generation-prepared" : RESULT_KEY_PREFIX}/${taskId}/${attemptId}/${index}`;
}

export function isResultKey(value: string): boolean {
  return /^generation-(?:results|prepared)\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9_-]{1,128}\/[0-9]{1,4}(?:_cover\.webp)?$/.test(
    value,
  );
}

export function matchesHostAllowlist(hostname: string, allowlist: string[]): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return allowlist.some((pattern) => {
    const normalized = pattern.toLowerCase().replace(/\.$/, "");
    if (normalized.startsWith("*.")) {
      const suffix = normalized.slice(1);
      return host.endsWith(suffix) && host.length > suffix.length;
    }
    return host === normalized;
  });
}

export function validateSourceUrl(value: string, allowlist: string[]): URL {
  const url = new URL(value);
  if (url.protocol !== "https:") throw new Error("source URL must use https");
  if (url.username || url.password || url.port)
    throw new Error("source URL has forbidden authority");
  if (!matchesHostAllowlist(url.hostname, allowlist)) {
    throw new Error(`source host is not allowlisted: ${url.hostname}`);
  }
  if (url.hostname === "localhost" || /^[0-9.:[\]]+$/.test(url.hostname)) {
    throw new Error("source URL must not target a literal host");
  }
  return url;
}

export function sortOutputs<T extends MaterializeOutput>(outputs: T[]): T[] {
  const sorted = [...outputs].sort((a, b) => a.index - b.index);
  const indexes = new Set<number>();
  for (const output of sorted) {
    if (indexes.has(output.index)) throw new Error("output indexes must be unique");
    indexes.add(output.index);
  }
  return sorted;
}
