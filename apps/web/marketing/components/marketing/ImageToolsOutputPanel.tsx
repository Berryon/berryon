import { DownloadSimpleIcon, FileImageIcon, ImagesIcon } from "@phosphor-icons/react";
import type { ImageToolsCopy } from "../../data/locales/image-tools";
import { downloadBlob, formatImageToolBytes, type ImageToolOutput } from "../../lib/image-tools";
import type { ImageToolMode } from "./image-tools-types";
import { FOCUS_RING, SOFT_BUTTON } from "./image-tools-ui";

interface ImageToolsOutputPanelProps {
  downloadAll: () => void;
  mode: ImageToolMode;
  outputs: ImageToolOutput[];
  ui: ImageToolsCopy;
}

export function ImageToolsOutputPanel({
  downloadAll,
  mode,
  outputs,
  ui,
}: ImageToolsOutputPanelProps) {
  return (
    <div className="border-border border-y py-4">
      <div className="flex flex-col gap-3 border-border border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-foreground">{ui.output.title}</p>
          <p className="mt-1 text-muted-foreground text-xs">
            {outputs.length} {ui.output.generated}
          </p>
        </div>
        <button
          className={`${FOCUS_RING} ${SOFT_BUTTON} inline-flex h-10 items-center justify-center gap-2 rounded-full border border-border bg-background/60 px-4 font-semibold text-sm hover:bg-muted/55 disabled:cursor-not-allowed disabled:opacity-45`}
          disabled={outputs.length === 0}
          onClick={downloadAll}
          type="button"
        >
          <DownloadSimpleIcon className="h-4 w-4" />
          {ui.controls.downloadAll}
        </button>
      </div>

      {outputs.length > 0 ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {outputs.map((output) => (
            <article
              className="overflow-hidden rounded-xl border border-border bg-background/70"
              data-testid="image-tool-output-card"
              key={output.id}
            >
              <div className="flex aspect-4/3 items-center justify-center bg-muted/35">
                <img
                  alt={`${output.fileName} preview`}
                  className="max-h-full max-w-full object-contain"
                  src={output.url}
                />
              </div>
              <div className="space-y-3 p-3">
                <div>
                  <p className="truncate text-sm font-medium text-foreground">{output.fileName}</p>
                  <p className="mt-1 text-muted-foreground text-xs">
                    {output.width} x {output.height} · {formatImageToolBytes(output.blob.size)}
                  </p>
                </div>
                <button
                  className={`${FOCUS_RING} ${SOFT_BUTTON} inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-border bg-background/60 px-4 font-semibold text-sm hover:bg-muted/55`}
                  onClick={() => downloadBlob(output.blob, output.fileName)}
                  type="button"
                >
                  <DownloadSimpleIcon className="h-4 w-4" />
                  {ui.output.download}
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="flex min-h-52 flex-col items-center justify-center px-6 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl border border-border bg-background">
            {mode === "slice" ? (
              <ImagesIcon className="h-5 w-5 text-muted-foreground" />
            ) : (
              <FileImageIcon className="h-5 w-5 text-muted-foreground" />
            )}
          </span>
          <p className="mt-4 text-sm font-medium text-foreground">{ui.output.emptyTitle}</p>
          <p className="mt-2 max-w-sm text-muted-foreground text-xs leading-5">
            {ui.output.emptyBody}
          </p>
        </div>
      )}
    </div>
  );
}
