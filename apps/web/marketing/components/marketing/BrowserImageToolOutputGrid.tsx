import { ArrowSquareOutIcon, DownloadSimpleIcon, FileTextIcon } from "@phosphor-icons/react";
import type { BrowserImageOutput } from "../../lib/browser-image-tools";
import { downloadBlob, formatImageToolBytes } from "../../lib/image-tools";
import { appUrl } from "../../lib/routes";
import { FOCUS_RING, SOFT_BUTTON } from "./image-tools-ui";

interface BrowserImageToolOutputLabels {
  downloadable: (count: number) => string;
  downloadAll: string;
  editInCanvas: string;
  noOutputBody: string;
  noOutputTitle: string;
  outputTitle: string;
}

const defaultOutputLabels: BrowserImageToolOutputLabels = {
  downloadable: (count) => `${count} downloadable ${count === 1 ? "file" : "files"}`,
  downloadAll: "Download all",
  editInCanvas: "Edit in Berryon canvas",
  noOutputBody: "Process local files to create downloadable output here.",
  noOutputTitle: "No output yet",
  outputTitle: "Output",
};

interface BrowserImageToolOutputGridProps {
  labels?: BrowserImageToolOutputLabels;
  outputs: BrowserImageOutput[];
  onDownloadAll: () => void;
}

export function BrowserImageToolOutputGrid({
  labels = defaultOutputLabels,
  outputs,
  onDownloadAll,
}: BrowserImageToolOutputGridProps) {
  return (
    <div className="border-border border-y py-4">
      <div className="flex flex-col gap-3 border-border border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-foreground">{labels.outputTitle}</p>
          <p className="mt-1 text-muted-foreground text-xs">
            {labels.downloadable(outputs.length)}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            className={`${FOCUS_RING} ${SOFT_BUTTON} inline-flex h-10 items-center justify-center gap-2 rounded-full border border-border bg-background/60 px-4 font-semibold text-sm hover:bg-muted/55 disabled:cursor-not-allowed disabled:opacity-45`}
            disabled={outputs.length === 0}
            onClick={onDownloadAll}
            type="button"
          >
            <DownloadSimpleIcon className="h-4 w-4" />
            {labels.downloadAll}
          </button>
          <a
            className={`${FOCUS_RING} ${SOFT_BUTTON} inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-4 font-semibold text-primary-foreground text-sm`}
            data-analytics-event="image_tool_canvas_cta"
            href={appUrl()}
          >
            <ArrowSquareOutIcon className="h-4 w-4" />
            {labels.editInCanvas}
          </a>
        </div>
      </div>

      {outputs.length > 0 ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {outputs.map((output) => (
            <article
              className="overflow-hidden rounded-xl border border-border bg-background/70"
              data-testid="browser-image-tool-output-card"
              key={output.id}
            >
              <div className="flex aspect-4/3 max-h-72 items-center justify-center bg-muted/35 p-3">
                {output.url ? (
                  <img
                    alt={`${output.fileName} preview`}
                    className="max-h-full max-w-full object-contain"
                    src={output.url}
                  />
                ) : (
                  <div className="grid gap-3 text-center">
                    <FileTextIcon className="mx-auto h-8 w-8 text-muted-foreground" />
                    {output.palette ? <PalettePreview colors={output.palette} /> : null}
                  </div>
                )}
              </div>
              <div className="space-y-3 p-3">
                <div>
                  <p className="truncate text-sm font-medium text-foreground">{output.fileName}</p>
                  <p className="mt-1 text-muted-foreground text-xs">
                    {output.width && output.height ? `${output.width} x ${output.height} · ` : ""}
                    {formatImageToolBytes(output.blob.size)}
                    {output.meta ? ` · ${output.meta}` : ""}
                  </p>
                </div>
                {output.palette ? <PalettePreview colors={output.palette} /> : null}
                <button
                  className={`${FOCUS_RING} ${SOFT_BUTTON} inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-border bg-background/60 px-4 font-semibold text-sm hover:bg-muted/55`}
                  onClick={() => downloadBlob(output.blob, output.fileName)}
                  type="button"
                >
                  <DownloadSimpleIcon className="h-4 w-4" />
                  Download
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="flex min-h-52 flex-col items-center justify-center px-6 text-center">
          <FileTextIcon className="h-8 w-8 text-muted-foreground" />
          <p className="mt-4 text-sm font-medium text-foreground">{labels.noOutputTitle}</p>
          <p className="mt-2 max-w-sm text-muted-foreground text-xs leading-5">
            {labels.noOutputBody}
          </p>
        </div>
      )}
    </div>
  );
}

function PalettePreview({ colors }: { colors: string[] }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {colors.map((color) => (
        <div className="overflow-hidden rounded-lg border border-border" key={color}>
          <div className="h-8" style={{ backgroundColor: color }} />
          <div className="bg-background px-1.5 py-1 text-center text-[10px] text-muted-foreground">
            {color}
          </div>
        </div>
      ))}
    </div>
  );
}
