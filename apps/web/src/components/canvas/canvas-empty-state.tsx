import { Button } from "@/components/ui/button";
import { getCurrentPageShapeCount, shouldShowCanvasEmptyState } from "@/lib/canvas-empty-state";
import { getFeatureGuideUrl } from "@/lib/feature-guide";
import { useAssetStore } from "@/stores/use-asset-store";
import { ImageSquare, PlayCircle, Sparkle, UploadSimple } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useEditor } from "tldraw";
import { createDraftMediaCard, openCanvasUploadPicker } from "./canvas-media-card";

interface CanvasEmptyStateProps {
  hydrated: boolean;
  suppressed: boolean;
}

export function CanvasEmptyState({ hydrated, suppressed }: CanvasEmptyStateProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const [shapeCount, setShapeCount] = useState(() => getCurrentPageShapeCount(editor));

  const syncShapeCount = useCallback(() => {
    setShapeCount(getCurrentPageShapeCount(editor));
  }, [editor]);

  useEffect(() => {
    syncShapeCount();
    return editor.store.listen(syncShapeCount, { scope: "document" });
  }, [editor, syncShapeCount]);

  useEffect(() => {
    if (hydrated) syncShapeCount();
  }, [hydrated, syncShapeCount]);

  if (!shouldShowCanvasEmptyState({ shapeCount, hydrated, suppressed })) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center px-6 py-24">
      <div
        className="pointer-events-auto w-full max-w-xl overscroll-contain rounded-2xl border border-border/80 bg-popover/75 p-5 shadow-lg backdrop-blur-md sm:p-6"
        onWheel={(event) => {
          if (Math.abs(event.deltaX) > 0) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        style={{ overscrollBehavior: "contain" }}
      >
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
          <Sparkle aria-hidden="true" className="h-4 w-4" />
          <span>{t("emptyState.eyebrow")}</span>
        </div>
        <h2 className="mt-3 text-xl font-semibold tracking-tight text-foreground">
          {t("emptyState.title")}
        </h2>
        <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
          {t("emptyState.description")}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button
            className="h-auto min-h-11 justify-start whitespace-normal px-3.5 py-3 text-left"
            onClick={() => createDraftMediaCard(editor, "image")}
          >
            <Sparkle aria-hidden="true" />
            <span>{t("emptyState.actions.describe")}</span>
          </Button>
          <Button
            className="h-auto min-h-11 justify-start whitespace-normal px-3.5 py-3 text-left"
            onClick={() => openCanvasUploadPicker(editor)}
            variant="secondary"
          >
            <UploadSimple aria-hidden="true" />
            <span>{t("emptyState.actions.upload")}</span>
          </Button>
          <Button
            className="h-auto min-h-11 justify-start whitespace-normal px-3.5 py-3 text-left"
            onClick={() => useAssetStore.getState().openDialog("canvas")}
            variant="outline"
          >
            <ImageSquare aria-hidden="true" />
            <span>{t("emptyState.actions.assets")}</span>
          </Button>
          <Button
            asChild
            className="h-auto min-h-11 justify-start whitespace-normal px-3.5 py-3 text-left"
            variant="ghost"
          >
            <a href={getFeatureGuideUrl("empty_canvas")} target="_blank" rel="noopener noreferrer">
              <PlayCircle aria-hidden="true" />
              <span>{t("emptyState.actions.featureGuide")}</span>
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
}
