import { ArrowsOutSimpleIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { type TLShapeId, useEditor, useValue } from "tldraw";
import { Button } from "@/components/ui/button";
import { useCanvasMediaPreview } from "./canvas-media-preview";
import { getCanvasMediaTarget } from "./canvas-media-target";
import { useMediaControlsLayoutMode } from "./use-media-controls-layout";

export function CanvasMediaSurface({
  shapeId,
  kind,
  children,
}: {
  shapeId: TLShapeId;
  kind: "image" | "video";
  children?: ReactNode;
}) {
  const editor = useEditor();
  const media = useCanvasMediaPreview();
  const { t } = useTranslation("canvas");
  const layout = useMediaControlsLayoutMode(shapeId);
  const selected = useValue(
    "media selected",
    () => editor.getSelectedShapeIds().includes(shapeId),
    [editor, shapeId],
  );
  const target = useValue("media target", () => getCanvasMediaTarget(editor, shapeId), [
    editor,
    shapeId,
  ]);
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();
  return (
    <div
      data-canvas-media-surface
      className="group/media relative h-full w-full"
      style={{ pointerEvents: "all" }}
    >
      {children}
      {kind === "image" && target && !media?.editing && layout !== "toolbar" && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("imagePreview.open")}
          title={t("imagePreview.open")}
          className="absolute right-1 top-1 h-8 w-8 rounded-md bg-black/55 text-white opacity-0 hover:bg-black/75 hover:text-white focus:opacity-100 group-hover/media:opacity-100 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
          style={{
            transform: "scale(var(--canvas-inv-zoom, 1))",
            transformOrigin: "top right",
            opacity: selected ? 1 : undefined,
          }}
          onPointerDown={stop}
          onPointerUp={stop}
          onDoubleClick={stop}
          onKeyDown={stop}
          onClick={(event) => {
            event.stopPropagation();
            if (!editor.getEditingShapeId() && !editor.getCroppingShapeId())
              media?.openPreview(target, event.currentTarget);
          }}
        >
          <ArrowsOutSimpleIcon />
        </Button>
      )}
    </div>
  );
}
