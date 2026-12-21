import type { aiImages } from "../db/schema";
import type { IR2Service } from "../services/types";
import { asMediaType } from "./explore-service-helpers";

type AiImageRow = typeof aiImages.$inferSelect;
type ExploreR2Service = Pick<IR2Service, "copyObject">;

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
};

function getExtensionFromKey(key: string) {
  const extension = key.split("?")[0]?.split(".").pop()?.toLowerCase();
  if (!extension || extension.includes("/")) {
    return null;
  }
  return extension;
}

function getPublishedAssetExtension(media: AiImageRow) {
  const keyExtension = getExtensionFromKey(media.r2Key);
  if (keyExtension) {
    return keyExtension;
  }

  const mimeExtension = EXT_BY_MIME[media.mimeType];
  if (mimeExtension) {
    return mimeExtension;
  }

  if (asMediaType(media.mediaType) === "video") {
    return "mp4";
  }

  return "png";
}

export function getExplorePublishedAssetKey(params: {
  workId: string;
  assetId: string;
  media: AiImageRow;
}) {
  const extension = getPublishedAssetExtension(params.media);
  return `explore/${params.workId}/assets/${params.assetId}.${extension}`;
}

export async function copyExploreAssetSnapshot(params: {
  r2Service: ExploreR2Service;
  workId: string;
  assetId: string;
  media: AiImageRow;
}) {
  const r2Key = getExplorePublishedAssetKey(params);
  const r2Url = await params.r2Service.copyObject(params.media.r2Key, r2Key);
  return { r2Key, r2Url };
}
