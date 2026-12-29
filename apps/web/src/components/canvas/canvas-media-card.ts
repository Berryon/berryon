import type { Editor, TLShapeId, VecLike } from "tldraw";
import { i18n } from "@/i18n";
import { requestCanvasSave } from "@/lib/canvas-events";
import { revealGenerationCard } from "@/lib/canvas-reveal";
import {
  createPlaceholderShape,
  findNonOverlappingPosition,
  getPlaceholderDimensions,
  getVideoPlaceholderDimensions,
} from "@/lib/image-assets";
import {
  DEFAULT_ASPECT_RATIO,
  DEFAULT_MODEL,
  DEFAULT_VIDEO_ASPECT_RATIO,
  DEFAULT_VIDEO_MODEL,
} from "@/stores/ai-store-constants";

export function createDraftMediaCard(
  editor: Editor,
  mode: "image" | "video",
  options?: { pagePoint?: VecLike },
) {
  // The toolbar button that calls this doesn't carry a selection context, so
  // we fall back to hardcoded defaults. The placeholder shape we create will
  // immediately become the new selection, and FloatingActionBar (keyed on
  // selection) will re-derive its own initial params from the new placeholder
  // meta — so there's no need to "prime" any shared store.
  const isVideo = mode === "video";
  const currentAspectRatio = isVideo ? DEFAULT_VIDEO_ASPECT_RATIO : DEFAULT_ASPECT_RATIO;
  const { width, height } = isVideo
    ? getVideoPlaceholderDimensions(currentAspectRatio)
    : getPlaceholderDimensions(currentAspectRatio);
  const position = options?.pagePoint
    ? { x: options.pagePoint.x, y: options.pagePoint.y }
    : findNonOverlappingPosition(editor, [], width, height);
  const model = isVideo ? DEFAULT_VIDEO_MODEL : DEFAULT_MODEL;

  const shapeId = createPlaceholderShape(editor, {
    taskId: `draft-${mode}-${Date.now()}`,
    aspectRatio: currentAspectRatio,
    modelId: model.id,
    modelName: model.name,
    prompt: "",
    imageSize: "1K",
    mediaType: mode,
    source: "draft",
    name:
      mode === "video"
        ? i18n.t("canvas:actionBar.videoCardName")
        : i18n.t("canvas:actionBar.imageCardName"),
    position: {
      x: position.x,
      y: options?.pagePoint ? position.y : position.y + height / 2,
      anchorLeft: !options?.pagePoint,
    },
  });

  editor.select(shapeId as TLShapeId);
  revealGenerationCard(editor, shapeId as TLShapeId);
  requestCanvasSave();
  return shapeId;
}

// Hold the detached picker input until it reports back; otherwise Chromium can garbage-collect
// it while the native dialog is open and the change event never fires.
let pendingUploadInput: HTMLInputElement | null = null;

export function openCanvasUploadPicker(editor: Editor, pagePoint?: VecLike) {
  const input = document.createElement("input");
  pendingUploadInput = input;
  input.type = "file";
  input.accept = "image/*,video/*";
  input.multiple = true;
  input.oncancel = () => {
    if (pendingUploadInput === input) pendingUploadInput = null;
  };
  input.onchange = () => {
    if (pendingUploadInput === input) pendingUploadInput = null;
    if (!input.files || input.files.length === 0) return;
    editor.putExternalContent({
      type: "files",
      files: Array.from(input.files),
      point: pagePoint ?? editor.getViewportPageBounds().center,
    });
  };
  input.click();
}
