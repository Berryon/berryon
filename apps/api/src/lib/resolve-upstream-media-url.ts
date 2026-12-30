import { BlockList, isIP } from "node:net";
import {
  MAX_ASSET_AUDIO_SIZE,
  MAX_BUFFERED_VIDEO_REFERENCE_SIZE,
  MAX_UPLOAD_SIZE,
  mediaKeyFromUrl,
} from "@repo/shared";
import { prepareImage } from "./image-processing";
import { getFalClient } from "./media-byok-context";
import { readR2Bytes } from "./r2";
import { shrinkReferenceImage } from "./reference-image-shrink";

const EXT_TO_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  aac: "audio/aac",
};

export function museAudioMimeType(key: string): string {
  const mime = /\.webm$/i.test(key) ? "audio/webm" : inferMimeFromKey(key, "");
  if (!mime.startsWith("audio/"))
    throw new Error("Use MP3, WAV, OGG, M4A, AAC or WebM audio for Muse Video 2");
  return mime;
}

function inferMimeFromKey(key: string, fallback: string): string {
  const ext = key.split(".").pop()?.toLowerCase() ?? "";
  return EXT_TO_MIME[ext] || fallback;
}

// Node also matches IPv4 addresses against mapped IPv6 rules. Keep the two lists
// separate so blocking the entire mapped range doesn't reject public IPv4.
const privateV4 = new BlockList();
const privateV6 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
  ["224.0.0.0", 3],
] as const) {
  privateV4.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [
  ["::", 96],
  ["::1", 128],
  ["::ffff:0:0", 96],
  ["0:0:0:0:ffff:0:0:0", 96],
  ["64:ff9b::", 96],
  ["64:ff9b:1::", 48],
  ["100::", 64],
  ["2001::", 32],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["fc00::", 7],
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
] as const) {
  privateV6.addSubnet(network, prefix, "ipv6");
}

export function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$|\.+$/g, "");
  const version = isIP(host);
  if (version === 4) return privateV4.check(host, "ipv4");
  if (version === 6) return privateV6.check(host, "ipv6");
  return (
    !host.includes(".") || // Includes single-label services such as redis, postgres and minio.
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localdomain") ||
    host.endsWith(".arpa")
  );
}

export function isSelfHostLocalMediaUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    return (
      url.protocol === "http:" ||
      Boolean(url.username || url.password) ||
      isPrivateOrLocalHostname(url.hostname)
    );
  } catch {
    return false;
  }
}

/**
 * When Self-Host stores media in local/private S3 (e.g. http://localhost:8080/media/...),
 * cloud providers like APIMart cannot fetch localhost URLs directly. Read the object via
 * internal S3 and inline it as a normalized image data URL.
 */
export function resolveUpstreamImageUrl(rawUrl: string): Promise<string> {
  return inlineLocalImage(rawUrl, async () => null);
}

export function resolveUpstreamReferenceUrl(rawUrl: string): Promise<string> {
  return inlineLocalImage(rawUrl, shrinkReferenceImage);
}

async function inlineLocalImage(
  rawUrl: string,
  shrink: typeof shrinkReferenceImage,
): Promise<string> {
  if (!isSelfHostLocalMediaUrl(rawUrl)) return rawUrl;
  const key = mediaKeyFromUrl(rawUrl);
  if (!key) throw new Error("Invalid local media resource");
  const rawBytes = await readR2Bytes(key, MAX_UPLOAD_SIZE);
  const prepared =
    (await shrink(rawBytes)) ?? (await prepareImage(rawBytes, { format: "jpeg-or-png" }));
  return `data:${prepared.mimeType};base64,${prepared.data.toString("base64")}`;
}

/**
 * For fal.ai requests referencing local Self-Host objects, upload bytes to fal temporary
 * storage so images and videos become public HTTPS URLs reachable by fal workers.
 */
export async function resolveUpstreamFalMediaUrl(
  rawUrl: string,
  kind: "image" | "video" | "audio" | "muse-audio" = "image",
  loadedBytes?: Buffer,
): Promise<string> {
  if (!isSelfHostLocalMediaUrl(rawUrl)) return rawUrl;
  const key = mediaKeyFromUrl(rawUrl);
  if (!key) throw new Error("Invalid local media resource");
  const maxSize =
    kind === "video"
      ? MAX_BUFFERED_VIDEO_REFERENCE_SIZE
      : kind === "muse-audio"
        ? MAX_ASSET_AUDIO_SIZE
        : kind === "audio"
          ? 15 * 1024 * 1024
          : MAX_UPLOAD_SIZE;
  const rawBytes = loadedBytes ?? (await readR2Bytes(key, maxSize));
  const fal = getFalClient();
  if (kind === "image") {
    const prepared = await prepareImage(rawBytes, { format: "jpeg-or-png" });
    const ext = prepared.mimeType.split("/")[1] ?? "png";
    const file = new File([new Uint8Array(prepared.data)], `upload.${ext}`, {
      type: prepared.mimeType,
    });
    return fal.storage.upload(file);
  }
  const mimeType =
    kind === "muse-audio"
      ? museAudioMimeType(key)
      : inferMimeFromKey(key, kind === "audio" ? "" : "video/mp4");
  if (kind === "audio" && mimeType !== "audio/mpeg" && mimeType !== "audio/wav") {
    throw new Error("fal.ai reference audio must be MP3 or WAV");
  }
  const filename = key.split("/").pop() || (kind === "audio" ? "upload.mp3" : "upload.mp4");
  const file = new File([new Uint8Array(rawBytes)], filename, { type: mimeType });
  return fal.storage.upload(file);
}
