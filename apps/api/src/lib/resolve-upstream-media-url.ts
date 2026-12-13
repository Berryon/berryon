import { isIP } from "node:net";
import { MAX_UPLOAD_SIZE, MAX_VIDEO_UPLOAD_SIZE, mediaKeyFromUrl } from "@repo/shared";
import { prepareImage } from "./image-processing";
import { getFalClient } from "./media-byok-context";
import { readR2Bytes } from "./r2";

const EXT_TO_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
};

function inferMimeFromKey(key: string, fallback: string): string {
  const ext = key.split(".").pop()?.toLowerCase() ?? "";
  return EXT_TO_MIME[ext] || fallback;
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host === "0.0.0.0" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }
  const ipVersion = isIP(host);
  if (ipVersion === 4) {
    const [a = -1, b = -1] = host.split(".").map(Number);
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  if (ipVersion === 6) {
    return (
      host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:")
    );
  }
  return false;
}

export function isSelfHostLocalMediaUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    return url.protocol === "http:" || isPrivateOrLocalHostname(url.hostname);
  } catch {
    return false;
  }
}

/**
 * When Self-Host stores media in local/private S3 (e.g. http://localhost:8080/media/...),
 * cloud providers like APIMart cannot fetch localhost URLs directly. Read the object via
 * internal S3 and inline it as a normalized image data URL.
 */
export async function resolveUpstreamImageUrl(rawUrl: string): Promise<string> {
  if (!isSelfHostLocalMediaUrl(rawUrl)) return rawUrl;
  const key = mediaKeyFromUrl(rawUrl);
  if (!key) throw new Error("Invalid local media resource");
  const rawBytes = await readR2Bytes(key, MAX_UPLOAD_SIZE);
  const prepared = await prepareImage(rawBytes, { format: "jpeg-or-png" });
  return `data:${prepared.mimeType};base64,${prepared.data.toString("base64")}`;
}

/**
 * For fal.ai requests referencing local Self-Host objects, upload bytes to fal temporary
 * storage so images and videos become public HTTPS URLs reachable by fal workers.
 */
export async function resolveUpstreamFalMediaUrl(
  rawUrl: string,
  kind: "image" | "video" = "image",
  loadedBytes?: Buffer,
): Promise<string> {
  if (!isSelfHostLocalMediaUrl(rawUrl)) return rawUrl;
  const key = mediaKeyFromUrl(rawUrl);
  if (!key) throw new Error("Invalid local media resource");
  const rawBytes =
    loadedBytes ??
    (await readR2Bytes(key, kind === "video" ? MAX_VIDEO_UPLOAD_SIZE : MAX_UPLOAD_SIZE));
  const fal = getFalClient();
  if (kind === "image") {
    const prepared = await prepareImage(rawBytes, { format: "jpeg-or-png" });
    const ext = prepared.mimeType.split("/")[1] ?? "png";
    const file = new File([new Uint8Array(prepared.data)], `upload.${ext}`, {
      type: prepared.mimeType,
    });
    return fal.storage.upload(file);
  }
  const mimeType = inferMimeFromKey(key, "video/mp4");
  const filename = key.split("/").pop() || "upload.mp4";
  const file = new File([new Uint8Array(rawBytes)], filename, { type: mimeType });
  return fal.storage.upload(file);
}
