import { createShapeId, type Editor, type TLImageShape, type TLShapeId } from "tldraw";
import { normalizeAspectRatio } from "@/lib/aspect-ratio";
import { findNonOverlappingPosition } from "@/lib/canvas-position";
import { type GenerationBinding, sanitizeSerializableMeta } from "@/lib/generation-binding";
import { createPlaceholderShape, updatePlaceholderWithImage } from "@/lib/image-assets";
import { slotLabel } from "./delivery-state";
import type { Delivery, DeliverySlot } from "./ledger-adapter";

export function deliveryShapeId(id: string, slot?: string) {
  const prefix = `delivery/${encodeURIComponent(id)}`;
  return createShapeId(slot === undefined ? prefix : `${prefix}/${encodeURIComponent(slot)}`);
}

export function removedShapes(editor: Editor): string[] {
  const removed = editor.getDocumentSettings().meta.removedDeliveryShapes;
  return Array.isArray(removed) ? removed.filter((id): id is string => typeof id === "string") : [];
}

function markRemoved(editor: Editor, id: TLShapeId, removed: boolean) {
  const ids = new Set(removedShapes(editor));
  if (ids.has(id) === removed) return;
  if (removed) ids.add(id);
  else ids.delete(id);
  editor.updateDocumentSettings({
    meta: sanitizeSerializableMeta({
      ...editor.getDocumentSettings().meta,
      removedDeliveryShapes: [...ids],
    }),
  });
}

export function observeDeliveryDeletion(editor: Editor, save: () => void) {
  return editor.sideEffects.registerAfterDeleteHandler("shape", (shape, source) => {
    if (source !== "user" || !shape.id.startsWith("shape:delivery/")) return;
    markRemoved(editor, shape.id, true);
    save();
  });
}

function bindingStatus(slot: DeliverySlot) {
  if (slot.artifact) return "applied";
  if (slot.state === "failed") return "failed";
  return "pending";
}

const tile = 168;
const gap = 20;

function tileBounds(index: number, columns: number, aspect: number) {
  const w = tile * Math.min(aspect, 1);
  const h = tile * Math.min(1 / aspect, 1);
  return {
    x: gap + (index % columns) * (tile + gap) + (tile - w) / 2,
    y: gap + Math.floor(index / columns) * (tile + gap) + (tile - h) / 2,
    w,
    h,
  };
}

// Previous snapshots store the aspect used at creation, including the original square default.
function stillInSlot(shape: TLImageShape, frame: TLShapeId, index: number, columns: number) {
  if (
    shape.parentId !== frame ||
    shape.rotation ||
    shape.props.crop ||
    typeof shape.meta.aspectRatio !== "string"
  )
    return false;
  const [w, h] = shape.meta.aspectRatio.split(":").map(Number);
  const bounds = tileBounds(index, columns, w / h);
  const close = (a: number, b: number) => Math.abs(a - b) < 0.000001;
  return (
    close(shape.x, bounds.x) &&
    close(shape.y, bounds.y) &&
    close(shape.props.w, bounds.w) &&
    close(shape.props.h, bounds.h)
  );
}

// Existing shapes are found by document-wide ID, even after reparenting or moving pages.
// Known pixel dimensions keep the placeholder swap synchronous inside the editor transaction.
export async function reconcileDelivery(
  editor: Editor,
  delivery: Delivery,
  restore = false,
  languages: readonly string[] = ["en"],
) {
  const removed = new Set(removedShapes(editor));
  const frame = deliveryShapeId(delivery.deliverableId);
  const columns = Math.min(delivery.slots.length, 3);
  if (!columns) return false;
  const materializations: Promise<void>[] = [];
  let changed = false;
  function canPlace(id: TLShapeId) {
    if (removed.has(id) && (restore || editor.getShape(id))) {
      markRemoved(editor, id, false);
      changed = true;
      return true;
    }
    return !removed.has(id);
  }
  editor.run(
    () => {
      if (canPlace(frame) && !editor.getShape(frame)) {
        const w = columns * (tile + gap) + gap;
        const h = Math.ceil(delivery.slots.length / columns) * (tile + gap) + gap;
        const position = findNonOverlappingPosition(editor, [], w, h);
        editor.createShape({
          id: frame,
          type: "frame",
          parentId: editor.getCurrentPageId(),
          ...position,
          props: { name: delivery.title, w, h },
          meta: sanitizeSerializableMeta({ deliverableId: delivery.deliverableId }),
        });
        changed = true;
      }
      for (const [i, slot] of delivery.slots.entries()) {
        const id = deliveryShapeId(delivery.deliverableId, slot.slotKey);
        if (!canPlace(id)) continue;
        const pixels = slot.artifact ?? slot.finalPixels ?? { width: 1, height: 1 };
        const aspectRatio = normalizeAspectRatio(`${pixels.width}:${pixels.height}`);
        const box = tileBounds(i, columns, pixels.width / pixels.height);
        if (!editor.getShape(id)) {
          if (!editor.getShape(frame)) continue;
          createPlaceholderShape(editor, {
            shapeId: id,
            parentId: frame,
            taskId: slot.taskId ?? id,
            source: "generating",
            name: slotLabel(delivery, slot, languages),
            prompt: "",
            modelId: "",
            modelName: "",
            imageSize: "",
            aspectRatio,
            displaySize: { width: box.w, height: box.h },
            position: { x: box.x + box.w / 2, y: box.y + box.h / 2 },
          });
          changed = true;
        }
        const shape = editor.getShape<TLImageShape>(id);
        if (shape?.type !== "image") continue;
        if (typeof shape.meta.attempt === "number" && shape.meta.attempt > slot.attempt) continue;
        let layoutEdited = shape.meta.deliveryLayoutEdited === true;
        if (
          !layoutEdited &&
          shape.meta.aspectRatio !== aspectRatio &&
          shape.meta.deliverableId === delivery.deliverableId &&
          shape.meta.slotKey === slot.slotKey
        ) {
          if (stillInSlot(shape, frame, i, columns)) {
            editor.updateShape({
              id,
              type: "image",
              x: box.x,
              y: box.y,
              props: { w: box.w, h: box.h },
            });
            changed = true;
          } else {
            layoutEdited = true;
          }
        }
        const meta = {
          ...(layoutEdited && { deliveryLayoutEdited: true }),
          aspectRatio,
          deliverableId: delivery.deliverableId,
          slotKey: slot.slotKey,
          attempt: slot.attempt,
          taskId: slot.taskId ?? id,
          deliveryState: slot.state,
        };
        const asset = slot.artifact;
        const generation: GenerationBinding = {
          version: 1,
          taskId: meta.taskId,
          outputIndex: 0,
          mediaType: "image",
          status: bindingStatus(slot),
          mediaId: asset?.assetId,
        };
        if (asset && shape.meta.imageId !== asset.assetId) {
          materializations.push(
            updatePlaceholderWithImage(
              editor,
              id,
              asset.url,
              asset.assetId,
              { ...meta, generation },
              asset,
              { preserveLayout: true, mimeType: asset.mimeType, filename: asset.filename },
            ),
          );
          changed = true;
        } else if (Object.entries(meta).some(([key, value]) => shape.meta[key] !== value)) {
          // Deliverable attempts settle against the accepted ledger asset. The generic task
          // poller must never substitute an unaccepted result after a failed or late attempt.
          editor.updateShape({
            id,
            type: "image",
            meta: sanitizeSerializableMeta({
              ...shape.meta,
              ...meta,
              generation,
            }),
          });
          changed = true;
        }
      }
    },
    { history: "ignore" },
  );
  await Promise.all(materializations);
  return changed;
}
