import type { ConfirmUploadResponse, PresignUploadResponse } from "@repo/shared";
import {
  AssetRecordType,
  createShapeId,
  type Editor,
  type TLImageShape,
  type TLShapeId,
} from "tldraw";
import { i18n } from "@/i18n";
import { api } from "@/lib/api";
import { requestCanvasSave } from "@/lib/canvas-events";
import { placeNextToShape } from "@/lib/canvas-placement";
import { loadCdnImage } from "@/lib/cdn-image";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import type { ImageMeta } from "@/lib/image-assets";
import { createImageEditGuard } from "@/lib/image-edit-target";
import { uploadErrorMessage } from "@/lib/upload-error-message";
import { useAIStore } from "@/stores/use-ai-store";
import {
  getCropOutputSize,
  getCroppedShapeBounds,
  getCropSourceRect,
  getImageEditRegion,
  type ImageEditRegion,
  type NormalizedCropRect,
} from "./image-crop-utils";

function waitForImage(img: HTMLImageElement): Promise<HTMLImageElement> {
  if (img.complete && img.naturalWidth > 0) return Promise.resolve(img);
  return new Promise((resolve, reject) => {
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image for crop"));
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Failed to export cropped image"));
        return;
      }
      resolve(blob);
    }, type);
  });
}

export async function exportImageCrop(options: {
  src: string;
  crop: NormalizedCropRect;
  shape: { width: number; height: number };
  region?: ImageEditRegion;
}): Promise<{ blob: Blob; width: number; height: number }> {
  const image = await waitForImage(loadCdnImage(options.src));
  const source = { width: image.naturalWidth, height: image.naturalHeight };
  const sourceRect = getCropSourceRect(options.crop, source, options.region);
  const outputSize = options.region
    ? { width: sourceRect.sw, height: sourceRect.sh }
    : getCropOutputSize({
        crop: options.crop,
        source,
        shape: options.shape,
      });

  const canvas = document.createElement("canvas");
  canvas.width = outputSize.width;
  canvas.height = outputSize.height;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Failed to prepare crop canvas");
  const { flipX, flipY } = options.region ?? {};
  if (flipX || flipY) {
    ctx.translate(flipX ? canvas.width : 0, flipY ? canvas.height : 0);
    ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  }
  ctx.drawImage(
    image,
    sourceRect.sx,
    sourceRect.sy,
    sourceRect.sw,
    sourceRect.sh,
    0,
    0,
    outputSize.width,
    outputSize.height,
  );

  const blob = await canvasToBlob(canvas, "image/png");
  return { blob, ...outputSize };
}

async function uploadCroppedImage(options: {
  blob: Blob;
  projectId: string;
  fileName: string;
  width: number;
  height: number;
}): Promise<ConfirmUploadResponse> {
  const file = new File([options.blob], options.fileName, { type: "image/png" });

  const presignRes = await api.api["ai-images"].presign.$post({
    json: {
      projectId: options.projectId,
      filename: options.fileName,
      contentType: "image/png",
      fileSize: file.size,
      width: options.width,
      height: options.height,
    },
  });
  const presignJson = await presignRes.json();
  if (!presignJson.success) {
    const error = (presignJson as { error?: { code?: string; message?: string } }).error;
    throw new Error(uploadErrorMessage(error, "canvas:errors.presignUploadFailed"));
  }
  const presign = presignJson.data as PresignUploadResponse;

  const putRes = await fetch(presign.uploadUrl, {
    method: "PUT",
    body: file,
    headers: { "Content-Type": "image/png" },
  });
  if (!putRes.ok) throw new Error(`R2 PUT failed: ${putRes.status}`);

  const confirmRes = await api.api["ai-images"].presign.confirm.$post({
    json: {
      projectId: options.projectId,
      key: presign.key,
      filename: options.fileName,
      contentType: "image/png",
      fileSize: file.size,
      width: options.width,
      height: options.height,
    },
  });
  const confirmJson = await confirmRes.json();
  if (!confirmJson.success) {
    const error = (confirmJson as { error?: { code?: string; message?: string } }).error;
    throw new Error(uploadErrorMessage(error, "canvas:errors.confirmUploadFailed"));
  }
  return confirmJson.data as ConfirmUploadResponse;
}

export async function applyImageCrop(options: {
  editor: Editor;
  projectId: string;
  shape: TLImageShape;
  imageUrl: string;
  crop: NormalizedCropRect;
}): Promise<TLShapeId | null> {
  const isActive = createImageEditGuard(
    options.editor,
    options.shape.id,
    options.projectId,
    () => useAIStore.getState().projectId,
  );
  if (!isActive()) return null;
  const fileName = `crop-${Date.now()}.png`;
  const exported = await exportImageCrop({
    src: options.imageUrl,
    region: getImageEditRegion(options.shape),
    crop: options.crop,
    shape: { width: options.shape.props.w, height: options.shape.props.h },
  });
  if (!isActive()) return null;
  const confirmed = await uploadCroppedImage({
    blob: exported.blob,
    projectId: options.projectId,
    fileName,
    width: exported.width,
    height: exported.height,
  });

  if (!isActive()) return null;

  const assetId = AssetRecordType.createId();
  const shapeId = createShapeId();
  const nextBounds = getCroppedShapeBounds({
    crop: options.crop,
    shape: {
      x: options.shape.x,
      y: options.shape.y,
      width: options.shape.props.w,
      height: options.shape.props.h,
    },
  });
  const previousMeta = options.shape.meta as ImageMeta | undefined;

  options.editor.markHistoryStoppingPoint();
  options.editor.createAssets([
    {
      id: assetId,
      type: "image",
      typeName: "asset",
      props: {
        name: fileName,
        src: confirmed.r2Url,
        w: exported.width,
        h: exported.height,
        mimeType: "image/png",
        isAnimated: false,
      },
      meta: {},
    },
  ]);
  options.editor.createShape<TLImageShape>({
    id: shapeId,
    type: "image",
    ...placeNextToShape(options.editor, options.shape.id, nextBounds),
    props: {
      assetId,
      w: nextBounds.width,
      h: nextBounds.height,
    },
    meta: sanitizeSerializableMeta({
      source: "uploaded",
      name: i18n.t("canvas:crop.resultName", { name: previousMeta?.name ?? fileName }),
      imageId: confirmed.id,
      originalFileName: fileName,
      originalWidth: exported.width,
      originalHeight: exported.height,
      croppedFromAssetId: options.shape.props.assetId,
      croppedAt: Date.now(),
    } satisfies Partial<ImageMeta>),
  });
  options.editor.select(shapeId);
  requestCanvasSave();
  return shapeId;
}
