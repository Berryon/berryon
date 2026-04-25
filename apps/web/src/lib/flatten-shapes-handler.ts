/**
 * Client-side flatten action:
 *   1. Paint selected shapes to a single PNG blob (flattenShapes).
 *   2. Upload that blob to R2 via the standard presign/confirm pipeline.
 *   3. Replace the selected shapes with a single merged image shape.
 *
 * No AI calls, no credits.
 */

import { api } from "@/lib/api";
import { uploadErrorMessage } from "@/lib/upload-error-message";
import type { ConfirmUploadResponse, PresignUploadResponse } from "@repo/shared";
import {
  AssetRecordType,
  type Editor,
  type TLImageShape,
  type TLShapeId,
  createShapeId,
} from "tldraw";
import { requestCanvasSave } from "./canvas-events";
import { sanitizeSerializableMeta } from "./generation-binding";
import type { ImageMeta } from "./image-assets";
import { flattenShapes, collectFlattenSources } from "./flatten-shapes";

export async function runFlattenShapes(opts: {
  editor: Editor;
  shapes: TLImageShape[];
  projectId: string;
}): Promise<void> {
  const { editor, shapes, projectId } = opts;

  const sources = collectFlattenSources(editor, shapes);
  if (sources.length < 2) {
    throw new Error("Merge requires at least 2 image layers with loaded assets");
  }

  const { blob, bbox, outputWidth, outputHeight } = await flattenShapes(editor, sources);

  const fileName = `merged-${Date.now()}.png`;
  const file = new File([blob], fileName, { type: "image/png" });

  // presign → PUT → confirm
  const presignRes = await api.api["ai-images"].presign.$post({
    json: {
      projectId,
      filename: fileName,
      contentType: "image/png",
      fileSize: file.size,
      width: outputWidth,
      height: outputHeight,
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
      projectId,
      key: presign.key,
      filename: fileName,
      contentType: "image/png",
      fileSize: file.size,
      width: outputWidth,
      height: outputHeight,
    },
  });
  const confirmJson = await confirmRes.json();
  if (!confirmJson.success) {
    const error = (confirmJson as { error?: { code?: string; message?: string } }).error;
    throw new Error(uploadErrorMessage(error, "canvas:errors.confirmUploadFailed"));
  }
  const confirmed = confirmJson.data as ConfirmUploadResponse;

  // Create the merged shape at the original selection bbox, then delete the
  // sources. One markHistoryStoppingPoint so Cmd+Z undoes the whole merge.
  editor.markHistoryStoppingPoint();

  const assetId = AssetRecordType.createId();
  editor.createAssets([
    {
      id: assetId,
      type: "image",
      typeName: "asset",
      props: {
        name: fileName,
        src: confirmed.r2Url,
        w: outputWidth,
        h: outputHeight,
        mimeType: "image/png",
        isAnimated: false,
      },
      meta: {},
    },
  ]);

  const mergedShapeId = createShapeId();
  editor.createShape({
    id: mergedShapeId,
    type: "image",
    x: bbox.x,
    y: bbox.y,
    props: { assetId, w: bbox.w, h: bbox.h },
    meta: sanitizeSerializableMeta({
      source: "uploaded",
      name: fileName,
      originalFileName: fileName,
      originalWidth: outputWidth,
      originalHeight: outputHeight,
      mergedFromShapeIds: shapes.map((s) => s.id),
    } satisfies Partial<ImageMeta>),
  });

  // Delete source shapes — same history entry as the create above.
  editor.deleteShapes(shapes.map((s) => s.id as TLShapeId));

  editor.select(mergedShapeId);
  requestCanvasSave();
}
