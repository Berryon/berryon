import type { TFunction } from "i18next";
import { toast } from "sonner";
import type { TLImageShape, TLShapeId, TLVideoShape } from "tldraw";
import type { ImageMeta } from "@/lib/image-assets";

interface UseToolbarVectorizeParams {
  t: TFunction<"canvas">;
  getSelectedShape: () => TLImageShape | TLVideoShape | null;
  getSelectedImageMeta: () => ImageMeta | null;
  onStartVectorize?: (shapeId: TLShapeId) => void;
}

export function useToolbarVectorize({
  t,
  getSelectedShape,
  getSelectedImageMeta,
  onStartVectorize,
}: UseToolbarVectorizeParams) {
  const handleVectorize = () => {
    const shape = getSelectedShape();
    if (shape?.type !== "image") return;
    const meta = getSelectedImageMeta();
    if (meta?.source === "generating" || meta?.source === "decomposing") {
      toast.error(t("floatingToolbar.vectorizeUnavailableGenerating"));
      return;
    }
    if (meta?.source === "uploading") {
      toast.error(t("floatingToolbar.vectorizeUnavailableUploading"));
      return;
    }
    if (meta?.source !== "draft") onStartVectorize?.(shape.id);
  };
  return { handleVectorize, isVectorizing: false };
}
