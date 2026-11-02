/**
 * Creates a compressed copy of a selected canvas image as a NEW media file.
 *
 * Mirrors the existing crop flow (`image-crop-handler.ts`):
 *   1. Re-encode the source pixels locally.
 *   2. Upload the compressed blob through the standard presign/PUT/confirm
 *      pipeline (no AI, no credits; the file does count toward storage).
 *   3. Create an image asset + shape next to the source, select it, save canvas.
 *
 * The original shape and asset are never modified.
 */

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
import { fitPlacedSize } from "@/lib/canvas-placement-size";
import { getImageExportMimeType, type ImageExportFormat } from "@/lib/download-utils";
import { DEFAULT_MAX_IMAGE_SIZE, type ImageMeta, sanitizeMeta } from "@/lib/image-assets";
import { getCompressBaseName, getCompressedFileName } from "@/lib/image-compress";
import { uploadErrorMessage } from "@/lib/upload-error-message";
import { useAIStore } from "@/stores/use-ai-store";

interface CreateCompressedCopyOptions {
  editor: Editor;
  projectId: string;
  sourceShape: TLImageShape;
  blob: Blob;
  sourceFileName: string;
  format: ImageExportFormat;
  width: number;
  height: number;
}

type CompressedImageMimeType = "image/jpeg" | "image/png" | "image/webp";

async function uploadCompressedImage(options: {
  projectId: string;
  file: File;
  contentType: CompressedImageMimeType;
  width: number;
  height: number;
}): Promise<ConfirmUploadResponse> {
  const { projectId, file, contentType, width, height } = options;

  const presignRes = await api.api["ai-images"].presign.$post({
    json: {
      projectId,
      filename: file.name,
      contentType,
      fileSize: file.size,
      width,
      height,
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
    headers: { "Content-Type": contentType },
  });
  if (!putRes.ok) throw new Error(`R2 PUT failed: ${putRes.status}`);

  const confirmRes = await api.api["ai-images"].presign.confirm.$post({
    json: {
      projectId,
      key: presign.key,
      filename: file.name,
      contentType,
      fileSize: file.size,
      width,
      height,
    },
  });
  const confirmJson = await confirmRes.json();
  if (!confirmJson.success) {
    const error = (confirmJson as { error?: { code?: string; message?: string } }).error;
    throw new Error(uploadErrorMessage(error, "canvas:errors.confirmUploadFailed"));
  }
  return confirmJson.data as ConfirmUploadResponse;
}

/**
 * Returns the new shape id, or null when the editor/project changed while the
 * upload was in flight (the uploaded object is then left as-is, same as the
 * existing crop/flatten flows).
 */
export async function createCompressedCanvasCopy(
  options: CreateCompressedCopyOptions,
): Promise<TLShapeId | null> {
  const { editor, projectId, sourceShape, blob, sourceFileName, format, width, height } = options;

  const fileName = getCompressedFileName(sourceFileName, format);
  const contentType = getImageExportMimeType(format);
  const file = new File([blob], fileName, { type: contentType });

  const confirmed = await uploadCompressedImage({
    projectId,
    file,
    contentType,
    width,
    height,
  });

  if (editor.isDisposed || useAIStore.getState().projectId !== projectId) return null;

  const sourceMeta = sourceShape.meta as ImageMeta | undefined;
  const baseName = getCompressBaseName(
    sourceMeta?.name || sourceMeta?.originalFileName || sourceFileName,
  );
  const displayName = i18n.t("canvas:floatingToolbar.compressResultName", { name: baseName });
  const displaySize = fitPlacedSize({ width, height }, DEFAULT_MAX_IMAGE_SIZE);
  const position = placeNextToShape(editor, sourceShape.id, displaySize);

  const assetId = AssetRecordType.createId();
  const shapeId = createShapeId();

  editor.markHistoryStoppingPoint();
  editor.createAssets([
    {
      id: assetId,
      type: "image",
      typeName: "asset",
      props: {
        name: fileName,
        src: confirmed.r2Url,
        w: width,
        h: height,
        mimeType: contentType,
        isAnimated: false,
      },
      meta: {},
    },
  ]);
  editor.createShape<TLImageShape>({
    id: shapeId,
    type: "image",
    ...position,
    props: {
      assetId,
      w: displaySize.width,
      h: displaySize.height,
    },
    meta: sanitizeMeta({
      source: "uploaded",
      mediaType: "image",
      name: displayName,
      imageId: confirmed.id,
      originalFileName: fileName,
      originalWidth: width,
      originalHeight: height,
      compressedFromShapeId: sourceShape.id,
    } satisfies Partial<ImageMeta>),
  });
  editor.select(shapeId);
  requestCanvasSave();

  return shapeId;
}
