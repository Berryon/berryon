import { MAX_ASSET_VIDEO_SIZE } from "@repo/shared";
import { api } from "@/lib/api";

/**
 * Upload a locally produced video blob (e.g. a playlist export) into the user's asset library so it
 * can be inserted back onto the canvas. Mirrors the audio uploader: presign → PUT R2 → confirm.
 */
export interface NodeFlowVideoUploadResult {
  assetId: string;
  url: string;
  title: string;
}

export interface NodeFlowVideoUploadInput {
  blob: Blob;
  filename: string;
  width: number;
  height: number;
  durationSeconds: number;
}

export async function uploadNodeFlowVideoBlob(
  input: NodeFlowVideoUploadInput,
): Promise<NodeFlowVideoUploadResult> {
  const { blob, filename, width, height, durationSeconds } = input;
  if (blob.size <= 0) throw new Error("video export is empty");
  if (blob.size > MAX_ASSET_VIDEO_SIZE) {
    throw new Error(
      `video export is larger than ${Math.round(MAX_ASSET_VIDEO_SIZE / 1024 / 1024)}MB`,
    );
  }
  const contentType = (blob.type || "video/mp4") as "video/mp4";
  const presignResponse = await api.api.assets.presign.$post({
    json: { contentType, fileSize: blob.size, filename },
  });
  const presignJson = await presignResponse.json();
  if (!presignJson.success) {
    throw new Error(presignJson.error?.message ?? "could not start the video upload");
  }
  const uploadResponse = await fetch(presignJson.data.uploadUrl, {
    method: "PUT",
    body: blob,
    headers: { "Content-Type": contentType },
  });
  if (!uploadResponse.ok) throw new Error("video upload to storage failed");
  const confirmResponse = await api.api.assets.presign.confirm.$post({
    json: {
      key: presignJson.data.key,
      filename,
      contentType,
      fileSize: blob.size,
      width: Math.max(1, Math.round(width)),
      height: Math.max(1, Math.round(height)),
      duration: Math.max(1, Math.round(durationSeconds)),
    },
  });
  const confirmJson = await confirmResponse.json();
  if (!confirmJson.success) {
    throw new Error(confirmJson.error?.message ?? "could not save the video asset");
  }
  if (!confirmJson.data.r2Url) throw new Error("video asset has no CDN url");
  return {
    assetId: confirmJson.data.id,
    url: confirmJson.data.r2Url,
    title: confirmJson.data.title ?? filename,
  };
}
