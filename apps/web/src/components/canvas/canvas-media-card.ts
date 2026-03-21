import { i18n } from "@/i18n";
import {
  createPlaceholderShape,
  findNonOverlappingPosition,
  getPlaceholderDimensions,
  getVideoPlaceholderDimensions,
} from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import type { Editor, TLShapeId, VecLike } from "tldraw";

export function createDraftMediaCard(
  editor: Editor,
  mode: "image" | "video",
  options?: { pagePoint?: VecLike },
) {
  const { aspectRatio, currentModel, currentVideoModel, setMediaMode, videoAspectRatio } =
    useAIStore.getState();

  const isVideo = mode === "video";
  const currentAspectRatio = isVideo ? videoAspectRatio : aspectRatio;
  const { width, height } = isVideo
    ? getVideoPlaceholderDimensions(currentAspectRatio)
    : getPlaceholderDimensions(currentAspectRatio);
  const position = options?.pagePoint
    ? { x: options.pagePoint.x, y: options.pagePoint.y }
    : findNonOverlappingPosition(editor, [], width, height);
  const model = isVideo ? currentVideoModel : currentModel;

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

  setMediaMode(mode);
  editor.select(shapeId as TLShapeId);
  return shapeId;
}

export function openCanvasUploadPicker(editor: Editor, pagePoint?: VecLike) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*,video/*";
  input.multiple = true;
  input.onchange = () => {
    if (!input.files || input.files.length === 0) return;
    editor.putExternalContent({
      type: "files",
      files: Array.from(input.files),
      point: pagePoint ?? editor.getViewportPageBounds().center,
    });
  };
  input.click();
}
