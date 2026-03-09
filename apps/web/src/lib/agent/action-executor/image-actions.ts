/**
 * Image generation agent actions
 */

import { requestCanvasSave } from "@/lib/canvas-events";
import {
  createPlaceholderShape,
  removePlaceholderShape,
  updatePlaceholderWithImage,
} from "@/lib/image-assets";
import { CHARACTER_CARD_TYPE } from "@/lib/shapes/character-card/character-card-types";
import type { Editor } from "tldraw";
import { setCharacterCardGenerating } from "./shape-actions";

// Maps placeholderId (from SSE) → tldraw shapeId
export const placeholderMap = new Map<string, string>();

export function executeGenerateImageStart(
  action: {
    placeholderId: string;
    prompt: string;
    aspectRatio?: string;
    position?: { x: number; y: number };
    characterCardName?: string;
  },
  editor: Editor,
): boolean {
  try {
    // For character card images, skip placeholder — image goes into the card
    if (action.characterCardName) {
      setCharacterCardGenerating(editor, action.characterCardName, true);
      return true;
    }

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
    characterCardName?: string;
  },
  editor: Editor,
): void {
  // For character card images, no placeholder was created — only update the card
  if (action.characterCardName) {
    const allShapes = editor.getCurrentPageShapes();
    const cardShape = allShapes.find(
      (s) =>
        s.type === CHARACTER_CARD_TYPE &&
        (s.props as { name?: string }).name === action.characterCardName,
    );
    if (cardShape) {
      const currentUrls =
        (cardShape.props as { referenceImageUrls?: string[] }).referenceImageUrls || [];
      editor.updateShape({
        id: cardShape.id,
        type: CHARACTER_CARD_TYPE,
        props: {
          referenceImageUrls: [...currentUrls, action.imageUrl],
          isGeneratingImage: false,
        },
      });
      requestCanvasSave();
    }
    return;
  }

  // Standard image generation: replace placeholder shape with real image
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
  action: { placeholderId: string; error: string; characterCardName?: string },
  editor: Editor,
): boolean {
  // For character card images, no placeholder was created — only clear loading state
  if (action.characterCardName) {
    setCharacterCardGenerating(editor, action.characterCardName, false);
    return true;
  }

  return removePlaceholderById(action.placeholderId, editor, "error");
}
