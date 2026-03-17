/**
 * Image generation agent actions
 */

import { requestCanvasSave } from "@/lib/canvas-events";
import {
  createPlaceholderShape,
  removePlaceholderShape,
  updatePlaceholderWithImage,
} from "@/lib/image-assets";
import type { Editor } from "tldraw";

// Maps placeholderId (from SSE) → tldraw shapeId
export const placeholderMap = new Map<string, string>();

export function executeGenerateImageStart(
  action: {
    placeholderId: string;
    prompt: string;
    aspectRatio?: string;
    position?: { x: number; y: number };
  },
  editor: Editor,
): boolean {
  try {
    const shapeId = createPlaceholderShape(editor, {
      taskId: action.placeholderId,
      aspectRatio: action.aspectRatio || "1:1",
      modelId: "agent",
      modelName: "Agent",
      prompt: action.prompt,
      imageSize: "1K",
      position: action.position,
    });

    placeholderMap.set(action.placeholderId, shapeId);
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to create image placeholder:", err);
    return false;
  }
}

export function executeGenerateImageResult(
  action: {
    placeholderId: string;
    imageUrl: string;
    imageId?: string;
    width: number;
    height: number;
  },
  editor: Editor,
): void {
  // Replace placeholder shape with real image
  const shapeId = placeholderMap.get(action.placeholderId);
  if (!shapeId) {
    console.warn("[Agent] No placeholder found for:", action.placeholderId);
    return;
  }

  placeholderMap.delete(action.placeholderId);

  // Fire-and-forget: updatePlaceholderWithImage is async (loads image dimensions)
  updatePlaceholderWithImage(editor, shapeId, action.imageUrl, action.imageId)
    .then(() => requestCanvasSave())
    .catch((err) => console.warn("[Agent] Failed to update placeholder with image:", err));
}

/** Remove a placeholder shape by its SSE placeholderId. Shared by image and video error handlers. */
export function removePlaceholderById(
  placeholderId: string,
  editor: Editor,
  label: string,
): boolean {
  const shapeId = placeholderMap.get(placeholderId);
  if (!shapeId) {
    console.warn(`[Agent] No placeholder found for ${label}:`, placeholderId);
    return false;
  }

  placeholderMap.delete(placeholderId);
  removePlaceholderShape(editor, shapeId);
  return true;
}

export function executeGenerateImageError(
  action: { placeholderId: string; error: string },
  editor: Editor,
): boolean {
  return removePlaceholderById(action.placeholderId, editor, "error");
}
