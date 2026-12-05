import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { ALLOWED_IMAGE_TYPES, type AllowedImageType, MAX_ASSET_IMAGE_SIZE } from "@repo/shared";
import sharp, { type Metadata } from "sharp";

const MAX_REDIRECTS = 3;
const REQUEST_TIMEOUT_MS = 15_000;

const MIME_TO_EXT: Record<AllowedImageType, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

const SHARP_FORMAT_TO_MIME: Record<string, AllowedImageType | undefined> = {
  png: "image/png",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

const ALLOWED_IMAGE_TYPE_SET = new Set<string>(ALLOWED_IMAGE_TYPES);

export class RemoteImageDownloadError extends Error {}

export interface DownloadedRemoteImage {
  data: Buffer;
  contentType: AllowedImageType;
  ext: string;
  fileSize: number;
  width: number;
  height: number;
  title: string;
}

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split(".").map((part) => Number(part));
  if (
    parts.length !== 4 ||
    parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  ) {
    return true;
  }

  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

function isPrivateIpv6(hostname: string): boolean {
  const normalized = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (normalized.startsWith("::ffff:")) {
    return isPrivateIpv4(normalized.slice("::ffff:".length));
  }
  return (
    normalized === "::" ||
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe80:")
  );
}

function assertPublicHttpUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new RemoteImageDownloadError("Enter a valid image URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new RemoteImageDownloadError("Only HTTP and HTTPS image URLs are supported");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new RemoteImageDownloadError("Only public image URLs are supported");
  }

  const ipVersion = isIP(hostname.replace(/^\[|\]$/g, ""));
  if (ipVersion === 4 && isPrivateIpv4(hostname)) {
    throw new RemoteImageDownloadError("Only public image URLs are supported");
  }
  if (ipVersion === 6 && isPrivateIpv6(hostname)) {
    throw new RemoteImageDownloadError("Only public image URLs are supported");
  }

  return parsed;
}

function isPrivateAddress(address: string): boolean {
  const ipVersion = isIP(address.replace(/^\[|\]$/g, ""));
  if (ipVersion === 4) return isPrivateIpv4(address);
  if (ipVersion === 6) return isPrivateIpv6(address);
  return true;
}

async function assertPublicResolvedHost(url: URL): Promise<void> {
  const hostname = url.hostname.toLowerCase();
  if (isIP(hostname.replace(/^\[|\]$/g, ""))) return;

  let addresses: { address: string }[];
  try {
    addresses = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new RemoteImageDownloadError("Could not resolve image URL host");
  }

  if (addresses.length === 0 || addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new RemoteImageDownloadError("Only public image URLs are supported");
  }
}

function normalizeContentType(value: string | null): string | null {
  if (!value) return null;
  return value.split(";")[0]?.trim().toLowerCase() || null;
}

function getAllowedContentType(
  declaredType: string | null,
  detectedFormat: string | undefined,
): AllowedImageType | null {
  const detectedType = detectedFormat ? SHARP_FORMAT_TO_MIME[detectedFormat] : null;
  if (detectedType) return detectedType;
  if (declaredType && ALLOWED_IMAGE_TYPE_SET.has(declaredType))
    return declaredType as AllowedImageType;
  return null;
}

function titleFromUrl(url: URL, fallbackTitle?: string): string {
  const explicitTitle = fallbackTitle?.trim();
  if (explicitTitle) return explicitTitle.slice(0, 255);

  const rawFilename = url.pathname.split("/").filter(Boolean).pop();
  if (!rawFilename) return "Linked image";

  try {
    return decodeURIComponent(rawFilename).slice(0, 255) || "Linked image";
  } catch {
    return rawFilename.slice(0, 255) || "Linked image";
  }
}

async function readLimitedBody(response: Response): Promise<Buffer> {
  if (!response.body) {
    return Buffer.from(await response.arrayBuffer());
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      totalBytes += value.byteLength;
      if (totalBytes > MAX_ASSET_IMAGE_SIZE) {
        await reader.cancel().catch(() => undefined);
        throw new RemoteImageDownloadError("Image exceeds the 20 MB asset limit");
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks, totalBytes);
}

async function fetchRemoteImage(url: URL, redirectCount = 0): Promise<Response> {
  await assertPublicResolvedHost(url);

  const response = await fetch(url, {
    method: "GET",
    redirect: "manual",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (response.status >= 300 && response.status < 400) {
    if (redirectCount >= MAX_REDIRECTS) {
      throw new RemoteImageDownloadError("Image URL has too many redirects");
    }
    const location = response.headers.get("location");
    if (!location) throw new RemoteImageDownloadError("Image URL redirect is missing a location");
    return fetchRemoteImage(
      assertPublicHttpUrl(new URL(location, url).toString()),
      redirectCount + 1,
    );
  }

  return response;
}

export async function downloadRemoteImage(
  rawUrl: string,
  title?: string,
): Promise<DownloadedRemoteImage> {
  const url = assertPublicHttpUrl(rawUrl);
  let response: Response;
  try {
    response = await fetchRemoteImage(url);
  } catch (error) {
    if (error instanceof RemoteImageDownloadError) throw error;
    throw new RemoteImageDownloadError("Could not download the image URL");
  }

  if (!response.ok) {
    throw new RemoteImageDownloadError("Could not download the image URL");
  }

  const declaredType = normalizeContentType(response.headers.get("content-type"));
  if (
    declaredType &&
    !declaredType.startsWith("image/") &&
    declaredType !== "application/octet-stream"
  ) {
    throw new RemoteImageDownloadError("The URL must point directly to an image file");
  }

  const contentLength = Number(response.headers.get("content-length") ?? 0);
  if (contentLength > MAX_ASSET_IMAGE_SIZE) {
    throw new RemoteImageDownloadError("Image exceeds the 20 MB asset limit");
  }

  const data = await readLimitedBody(response);

  let metadata: Metadata;
  try {
    metadata = await sharp(data).metadata();
  } catch {
    throw new RemoteImageDownloadError("The URL must point directly to a supported image file");
  }

  const contentType = getAllowedContentType(declaredType, metadata.format);
  if (!contentType) {
    throw new RemoteImageDownloadError("Supported image types are PNG, JPEG, WebP, and GIF");
  }
  if (!metadata.width || !metadata.height) {
    throw new RemoteImageDownloadError("Could not read image dimensions");
  }

  return {
    data,
    contentType,
    ext: MIME_TO_EXT[contentType],
    fileSize: data.length,
    width: metadata.width,
    height: metadata.height,
    title: titleFromUrl(url, title),
  };
}
