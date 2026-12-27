import { MAX_VIDEO_UPLOAD_SIZE } from "@repo/shared";
import { isImageCdnHost } from "@repo/shared/media-location";
import sharp from "sharp";
import type { IR2Service } from "../services/types";
import { renderVideoCoverFrame } from "./internal-media/video-cover";
import { isLocalStorageDriver } from "./local-storage";
import {
  VIDEO_COVER_QUALITY,
  VIDEO_COVER_WIDTH,
  videoCoverTarget,
  videoCoverTimestamp,
} from "./media-cover";
import { readR2Bytes } from "./r2";

const FRAME_TIMEOUT_MS = 12_000;
const MAX_FRAME_BYTES = 8 * 1024 * 1024;

/**
 * Cloudflare frame extraction URL for a Berryon-hosted upload.
 *
 * Uploads are stored in the images bucket, so the frame is rendered once at confirm time instead
 * of on every list view. The transform emits JPEG; the caller converts it to the WebP cover.
 */
export function buildUploadFrameUrl(
  videoUrl: string,
  durationSeconds?: number | null,
): string | null {
  const target = videoCoverTarget(videoUrl);
  if (!target) return null;
  let source: URL;
  try {
    source = new URL(videoUrl);
  } catch {
    return null;
  }
  if (!isImageCdnHost(source.hostname)) return null;
  const time = videoCoverTimestamp(durationSeconds);
  return `${source.origin}/cdn-cgi/media/mode=frame,time=${time},width=${VIDEO_COVER_WIDTH},height=${VIDEO_COVER_WIDTH},fit=cover,format=jpg/${source.href}`;
}

/**
 * Render and persist one WebP cover for an uploaded video. Returns null when the frame cannot be
 * rendered (unsupported host, transform failure, oversized source). Never throws.
 */
export async function generateUploadVideoCover(input: {
  videoUrl: string;
  key: string;
  durationSeconds?: number | null;
  r2: Pick<IR2Service, "upload">;
}): Promise<{ coverKey: string; coverUrl: string } | null> {
  if (process.env.NODE_ENV === "test") return null;
  const target = videoCoverTarget(input.videoUrl);
  if (target?.bucket !== "berryon-images") return null;
  const frameUrl = buildUploadFrameUrl(input.videoUrl, input.durationSeconds);
  if (!frameUrl) {
    if (!isLocalStorageDriver()) return null;
    try {
      const bytes = await readR2Bytes(input.key, MAX_VIDEO_UPLOAD_SIZE);
      const rendered = await renderVideoCoverFrame(
        bytes,
        input.durationSeconds ?? undefined,
        FRAME_TIMEOUT_MS,
      );
      if (!rendered) return null;
      const uploaded = await input.r2.upload({
        key: target.coverKey,
        data: rendered.data,
        contentType: rendered.mimeType,
        cacheControl: "public, max-age=1728000",
      });
      return { coverKey: target.coverKey, coverUrl: uploaded.url };
    } catch {
      return null;
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FRAME_TIMEOUT_MS);
  try {
    const response = await fetch(frameUrl, { signal: controller.signal });
    if (!response.ok) return null;
    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
    if (!contentType.startsWith("image/")) return null;
    const frame = Buffer.from(await response.arrayBuffer());
    if (frame.byteLength === 0 || frame.byteLength > MAX_FRAME_BYTES) return null;
    const cover = await sharp(frame)
      .rotate()
      .resize({
        width: VIDEO_COVER_WIDTH,
        height: VIDEO_COVER_WIDTH,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: VIDEO_COVER_QUALITY })
      .toBuffer();
    const uploaded = await input.r2.upload({
      key: target.coverKey,
      data: cover,
      contentType: "image/webp",
      cacheControl: "public, max-age=1728000",
    });
    return { coverKey: target.coverKey, coverUrl: uploaded.url };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
