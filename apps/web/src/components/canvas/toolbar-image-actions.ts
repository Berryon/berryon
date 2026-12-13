import type { TFunction } from "i18next";
import { toast } from "sonner";
import type { Editor, TLImageShape } from "tldraw";
import { requestCanvasSave } from "@/lib/canvas-events";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { useAIStore } from "@/stores/use-ai-store";
import type { FloatingToolbarProps } from "./floating-toolbar";
import type { useMediaToolbarLayout } from "./use-media-toolbar-layout";

type ImageActions = Pick<
  ReturnType<typeof useMediaToolbarLayout>,
  "getSelectedShape" | "getSelectedAssetUrl" | "getSelectedImageMeta"
> & {
  editor: Editor;
  t: TFunction<"canvas">;
  projectId?: string | null;
  props: FloatingToolbarProps;
};
export function getToolbarImageActions({
  editor,
  props,
  t,
  projectId,
  getSelectedShape,
  getSelectedAssetUrl,
  getSelectedImageMeta,
}: ImageActions) {
  const {
    onStartEditText,
    onStartAdjust,
    onStartAnnotationEdit,
    onStartStudioEdit,
    onStartPinMode,
    onStartMockup,
  } = props;
  /** Selected image that has settled; toasts the matching wait message otherwise. */
  const getReadyImageShape = (): TLImageShape | null => {
    const shape = getSelectedShape();
    if (shape?.type !== "image") return null;
    const meta = getSelectedImageMeta();
    if (meta?.source === "generating" || meta?.source === "decomposing") {
      toast.error(t("floatingToolbar.annotationEditUnavailableGenerating"));
      return null;
    }
    if (meta?.source === "uploading") {
      toast.error(t("floatingToolbar.annotationEditUnavailableUploading"));
      return null;
    }
    return shape;
  };

  const handleEraser = () => {
    const shape = getReadyImageShape();
    const assetUrl = getSelectedAssetUrl();
    if (!shape || !assetUrl) return;
    if (onStartStudioEdit) {
      onStartStudioEdit(shape.id, "mask");
    } else {
      useAIStore.getState().enterInpaintMode(shape.id, assetUrl);
    }
  };

  const handleEditText = () => {
    const shape = getReadyImageShape();
    if (!shape) return;
    if (onStartStudioEdit) {
      onStartStudioEdit(shape.id, "text");
    } else {
      onStartEditText?.(shape.id);
    }
  };

  const handleAdjust = () => {
    const shape = getReadyImageShape();
    if (shape) onStartAdjust?.(shape.id);
  };

  const handleFlip = (axis: "flipX" | "flipY") => {
    const shape = getReadyImageShape();
    if (!shape) return;
    editor.markHistoryStoppingPoint();
    editor.updateShape({
      id: shape.id,
      type: shape.type,
      meta: sanitizeSerializableMeta({ ...shape.meta, [axis]: shape.meta[axis] !== true }),
    });
    requestCanvasSave();
  };

  const handleRotate90 = () => {
    const shape = getReadyImageShape();
    if (!shape) return;
    editor.markHistoryStoppingPoint();
    editor.rotateShapesBy([shape.id], Math.PI / 2);
    requestCanvasSave();
  };

  const handleAnnotationEdit = () => {
    if (!getSelectedAssetUrl() || !projectId) return;
    const shape = getReadyImageShape();
    if (!shape) return;
    if (onStartStudioEdit) onStartStudioEdit(shape.id, "object");
    else onStartAnnotationEdit?.(shape.id);
  };
  const handlePinMode = () => {
    const shape = getReadyImageShape();
    if (shape) onStartPinMode?.(shape.id);
  };
  const handleMockup = () => {
    const shape = getReadyImageShape();
    if (shape) onStartMockup?.(shape.id);
  };
  return {
    handleAnnotationEdit,
    handlePinMode,
    handleMockup,
    handleEraser,
    handleEditText,
    handleAdjust,
    handleFlip,
    handleRotate90,
  };
}
