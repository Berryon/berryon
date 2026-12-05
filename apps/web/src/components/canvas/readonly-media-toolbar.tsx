import { ArrowsOutSimpleIcon, PlayPauseIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { useEditor, useValue } from "tldraw";
import { Button } from "@/components/ui/button";
import { useCanvasMediaPreview } from "./canvas-media-preview";
import { getCanvasMediaTarget } from "./canvas-media-target";

/** Read-only canvases have no editing toolbar to provide the small-media fallback. */
export function ReadonlyMediaToolbar() {
  const editor = useEditor();
  const media = useCanvasMediaPreview();
  const { t } = useTranslation("canvas");
  const target = useValue("readonly media selection", () => {
    const selected = editor.getSelectedShapeIds();
    return selected.length === 1 ? getCanvasMediaTarget(editor, selected[0]) : null;
  }, [editor]);
  if (!target) return null;
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();
  return (
    <div
      role="toolbar"
      aria-label={target.label}
      className="pointer-events-auto absolute left-1/2 top-3 z-50 flex -translate-x-1/2 gap-1 rounded-full border border-border bg-popover p-1 overscroll-contain"
      onPointerDown={stop}
      onPointerUp={stop}
      onKeyDown={stop}
      onWheel={(event) => {
        if (event.deltaX) event.preventDefault();
        event.stopPropagation();
      }}
    >
      {target.kind === "video" && (
        <Button
          variant="ghost"
          size="icon"
          className="[@media(pointer:coarse)]:size-11"
          aria-label={t("videoPreview.togglePlayback")}
          title={t("videoPreview.togglePlayback")}
          onClick={() => media?.session.togglePlayback(target)}
        >
          <PlayPauseIcon />
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        className="[@media(pointer:coarse)]:size-11"
        aria-label={t("imagePreview.open")}
        title={t("imagePreview.open")}
        onClick={(event) => media?.openPreview(target, event.currentTarget)}
      >
        <ArrowsOutSimpleIcon />
      </Button>
    </div>
  );
}
