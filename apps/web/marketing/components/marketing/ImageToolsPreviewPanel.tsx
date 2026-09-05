import type { RefObject } from "react";
import type { ImageToolsCopy } from "../../data/locales/image-tools";
import { type LoadedImageFile, calculateSlices } from "../../lib/image-tools";
import type { ImageToolMode } from "./image-tools-types";
import { FOCUS_RING, SOFT_BUTTON } from "./image-tools-ui";

interface ImageToolsPreviewPanelProps {
  addCutFromPointer: (clientY: number) => void;
  cutYs: number[];
  loadedFile: LoadedImageFile | null;
  mode: ImageToolMode;
  onClearCuts: () => void;
  onRemoveCut: (index: number) => void;
  previewFrameRef: RefObject<HTMLDivElement | null>;
  ui: ImageToolsCopy;
}

export function ImageToolsPreviewPanel({
  addCutFromPointer,
  cutYs,
  loadedFile,
  mode,
  onClearCuts,
  onRemoveCut,
  previewFrameRef,
  ui,
}: ImageToolsPreviewPanelProps) {
  if (!loadedFile) {
    return (
      <div className="flex min-h-120 items-center justify-center rounded-xl border border-border bg-background/60 p-6 text-center text-muted-foreground text-xs leading-5">
        {ui.preview.empty}
      </div>
    );
  }

  if (mode === "convert") {
    return (
      <div className="flex min-h-120 items-center justify-center overflow-hidden rounded-xl border border-border bg-background p-3">
        <img
          alt={ui.preview.convertAlt}
          className="max-h-[70vh] max-w-full object-contain"
          src={loadedFile.objectUrl}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <p className="text-muted-foreground text-xs leading-5">{ui.slice.preview}</p>
        <button
          className={`${FOCUS_RING} ${SOFT_BUTTON} rounded-full border border-border bg-background/60 px-3 py-1.5 font-medium text-xs hover:bg-muted/55`}
          onClick={onClearCuts}
          type="button"
        >
          {ui.slice.removeCut}
        </button>
      </div>
      <div className="max-h-[68vh] overflow-auto rounded-xl border border-border bg-background p-2">
        <div
          className="relative mx-auto w-full overflow-hidden rounded-lg"
          onPointerDown={(event) => addCutFromPointer(event.clientY)}
          ref={previewFrameRef}
        >
          <img
            alt={ui.preview.freeCropAlt}
            className="block w-full select-none"
            draggable={false}
            src={loadedFile.objectUrl}
          />
          {cutYs.map((cutY, index) => (
            <button
              aria-label={`${ui.slice.removeCut} ${index + 1}`}
              className={`${FOCUS_RING} absolute left-0 z-10 flex h-8 w-full -translate-y-1/2 cursor-pointer items-center`}
              key={cutY}
              onClick={(event) => {
                event.stopPropagation();
                onRemoveCut(index);
              }}
              style={{ top: `${(cutY / loadedFile.height) * 100}%` }}
              type="button"
            >
              <span className="h-px flex-1 bg-primary" />
              <span className="rounded-full border border-primary/45 bg-primary px-2 py-0.5 font-medium text-[10px] text-primary-foreground shadow-xs">
                {Math.round(cutY)}
                {ui.controls.pixels}
              </span>
              <span className="h-px flex-1 bg-primary" />
            </button>
          ))}
        </div>
      </div>
      <p className="text-muted-foreground text-xs">
        {
          calculateSlices({
            sourceWidth: loadedFile.width,
            sourceHeight: loadedFile.height,
            cutYs,
          }).length
        }{" "}
        {ui.slice.parts} {cutYs.length > 0 ? `· ${cutYs.length} ${ui.slice.cuts}` : ""}
      </p>
    </div>
  );
}
