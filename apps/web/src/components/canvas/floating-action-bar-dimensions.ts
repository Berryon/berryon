import { validateGptImage2Dimensions } from "@repo/shared";
import type { Editor } from "tldraw";
import type { SelectionState } from "@/hooks/use-selection-state";
import { syncDraftPlaceholderAspectRatio } from "@/lib/placeholder-shape";

export function syncSelectedImagePlaceholderDimensions(
  editor: Editor,
  selection: SelectionState,
  width: number,
  height: number,
): void {
  if (selection.type !== "single-placeholder" || selection.mediaType !== "image") {
    return;
  }
  if (validateGptImage2Dimensions(width, height) !== null) {
    return;
  }

  syncDraftPlaceholderAspectRatio(editor, selection.shapeId, {
    aspectRatio: `${width}:${height}`,
    mediaType: "image",
    requestedWidth: width,
    requestedHeight: height,
  });
}
