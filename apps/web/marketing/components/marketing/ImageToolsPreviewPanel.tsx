import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ImageToolsCopy } from "../../data/locales/image-tools";
import { calculateSlices, type LoadedImageFile } from "../../lib/image-tools";
import type { ImageToolMode } from "./image-tools-types";
import { FOCUS_RING, SOFT_BUTTON } from "./image-tools-ui";

interface ImageToolsPreviewPanelProps {
  cutYs: number[];
  loadedFile: LoadedImageFile | null;
  mode: ImageToolMode;
  onAddCut: (position: number) => void;
  onClearCuts: () => void;
  onRemoveCut: (position: number) => void;
  ui: ImageToolsCopy;
}

export function ImageToolsPreviewPanel({
  cutYs,
  loadedFile,
  mode,
  onAddCut,
  onClearCuts,
  onRemoveCut,
  ui,
}: ImageToolsPreviewPanelProps) {
  if (!loadedFile) {
    return (
      <div className="public-tool-preview flex items-center justify-center rounded-xl border border-border bg-background/60 p-6 text-center text-muted-foreground text-xs leading-5">
        {ui.preview.empty}
      </div>
    );
  }

  if (mode === "convert") {
    return (
      <div className="public-tool-preview flex items-center justify-center overflow-hidden rounded-xl border border-border bg-background p-3">
        <img alt={ui.preview.convertAlt} className="public-tool-media" src={loadedFile.objectUrl} />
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
          {ui.slice.clearCuts}
        </button>
      </div>
      {loadedFile.height > 1 && (
        <form
          className="flex items-end gap-2"
          key={loadedFile.objectUrl}
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            onAddCut(Number(new FormData(form).get("cutPosition")));
            form.reset();
          }}
        >
          <div className="grid min-w-0 gap-2">
            <label className="font-medium text-sm" htmlFor="image-tools-cut-position">
              {ui.slice.cutPosition}
            </label>
            <Input
              className="bg-background"
              id="image-tools-cut-position"
              max={loadedFile.height - 1}
              min={1}
              name="cutPosition"
              required
              step={1}
              type="number"
            />
          </div>
          <Button className="h-11" type="submit" variant="outline">
            {ui.slice.addCut}
          </Button>
        </form>
      )}
      <div className="h-[var(--public-tool-preview-height)] overflow-auto rounded-xl border border-border bg-background p-2">
        <div className="relative mx-auto w-full overflow-hidden rounded-lg">
          <img
            alt={ui.preview.freeCropAlt}
            className="block w-full select-none"
            draggable={false}
            onPointerDown={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              if (rect.height > 0) {
                onAddCut(((event.clientY - rect.top) / rect.height) * loadedFile.height);
              }
            }}
            src={loadedFile.objectUrl}
          />
          {cutYs.map((cutY) => (
            <button
              aria-label={`${ui.slice.removeCut} ${cutY}${ui.controls.pixels}`}
              className={`${FOCUS_RING} absolute left-0 z-10 flex h-8 w-full -translate-y-1/2 cursor-pointer items-center`}
              key={cutY}
              onClick={() => onRemoveCut(cutY)}
              style={{ top: `${(cutY / loadedFile.height) * 100}%` }}
              type="button"
            >
              <span className="h-px flex-1 bg-primary" />
              <span className="rounded-full border border-primary/45 bg-primary px-2 py-0.5 font-medium text-[10px] text-primary-foreground shadow-xs">
                {cutY}
                {ui.controls.pixels}
              </span>
              <span className="h-px flex-1 bg-primary" />
            </button>
          ))}
        </div>
      </div>
      <p className="text-muted-foreground text-xs" role="status">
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
