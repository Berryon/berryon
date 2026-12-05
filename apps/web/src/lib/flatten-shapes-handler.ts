import { sortByIndex } from "tldraw";
/**
 * Client-side flatten action:
 *   1. Render selected artwork with the same font and export rules as PNG downloads.
 *   2. Upload that blob to R2 via the standard presign/confirm pipeline.
 *   3. Replace the selected shapes with a single merged image shape.
 *
 * No AI calls, no credits.
 */

import type { ConfirmUploadResponse, PresignUploadResponse } from "@repo/shared";
import { AssetRecordType, createShapeId, type Editor, type TLShape } from "tldraw";
import { i18n } from "@/i18n";
import { api } from "@/lib/api";
import { uploadErrorMessage } from "@/lib/upload-error-message";
import { artworkFingerprint, renderArtwork } from "./canvas-artwork-export";
import { requestCanvasSave } from "./canvas-events";
import { editableSiblings, preserveGroupRemainders, selectionRoots } from "./canvas-layer-actions";
import { sanitizeSerializableMeta } from "./generation-binding";
import type { ImageMeta } from "./image-assets";

const pending = new WeakSet<Editor>();

export async function runFlattenShapes(opts: {
  editor: Editor;
  shapes: TLShape[];
  projectId: string;
  boundsMode?: "original" | "content";
}): Promise<void> {
  const { editor, shapes, projectId } = opts;

  if (pending.has(editor)) return;
  const ids = selectionRoots(
    editor,
    shapes.map((s) => s.id),
  );
  if (!editableSiblings(editor, ids)) throw new Error(i18n.t("canvas:layers.sameParentRequired"));
  const roots = ids.map((id) => editor.getShape(id)!);
  // Flattening overlaps under inherited opacity would apply that opacity twice.
  if (editor.getShapeAncestors(roots[0]).some((s) => s.opacity !== 1))
    throw new Error(i18n.t("canvas:layers.mergeTransparentParent"));
  if (roots.length < 2 && roots[0]?.type !== "group")
    throw new Error(i18n.t("canvas:layers.mergeSelection"));
  const parentId = roots[0].parentId;
  const index = [...roots].sort(sortByIndex).at(-1)!.index;
  pending.add(editor);
  try {
    const {
      blob,
      bbox,
      width: outputWidth,
      height: outputHeight,
      fingerprint,
    } = await renderArtwork(editor, ids, "png", opts.boundsMode);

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

    if (editor.isDisposed || fingerprint !== artworkFingerprint(editor, ids))
      throw new Error(i18n.t("canvas:layers.changedDuringMerge"));

    // Create the merged shape at the original selection bbox, then delete the
    // sources. One markHistoryStoppingPoint so Cmd+Z undoes the whole merge.
    const restoreRemainders = preserveGroupRemainders(editor, ids);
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
    editor.run(() => {
      editor.createShape({
        id: mergedShapeId,
        parentId: editor.getCurrentPageId(),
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
      editor.reparentShapes([mergedShapeId], parentId, index);
      editor.deleteShapes(ids);

      editor.select(mergedShapeId);
    });
    restoreRemainders();
    requestCanvasSave();
  } finally {
    pending.delete(editor);
  }
}
