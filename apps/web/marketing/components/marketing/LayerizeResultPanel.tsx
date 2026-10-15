import {
  FileZipIcon,
  ImageSquareIcon,
  SpinnerGapIcon,
  StackSimpleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import type { LayerizeDraftLayer } from "@/lib/layerize-draft";
import { layerizePreviewCopy } from "../../data/locales/layerize-preview";
import type { MarketingLocale } from "../../lib/i18n";
import { downloadLayerArchive } from "../../lib/layerize-download";
import { LayerizePreview } from "./LayerizePreview";
import type { LayerizeResultLayer, LayerizeToolStatus } from "./layerize-tool-types";

type Props = {
  locale: MarketingLocale;
  canCancel: boolean;
  cancelling: boolean;
  cancellationRequested: boolean;
  error: string | null;
  layers: LayerizeResultLayer[];
  hasEdits: boolean;
  isContinuing: boolean;
  modelLabel: string;
  onCancel: () => void;
  onContinue: () => void;
  onDownload: () => void;
  onLayerChange: (patch: LayerizeDraftLayer) => void;
  onReset: () => void;
  status: LayerizeToolStatus;
  taskId: string | null;
};

type PreviewCopy = { [Key in keyof typeof layerizePreviewCopy.en]: string };

function LoadingLayers({
  copy,
  modelLabel,
  status,
}: {
  copy: PreviewCopy;
  modelLabel: string;
  status: LayerizeToolStatus;
}) {
  const description =
    status === "submitting" ? copy.uploadPending : `${modelLabel} ${copy.separating}`;
  return (
    <div className="public-tool-preview content-center gap-5 px-3 py-10 text-center">
      <div className="mx-auto grid grid-cols-3 items-center gap-2">
        {[0, 1, 2].map((index) => (
          <span
            className="layerize-checker block h-20 w-16 animate-pulse rounded-lg border border-black/6"
            key={index}
            style={{ animationDelay: `${index * 160}ms` }}
          />
        ))}
      </div>
      <div>
        <p className="inline-flex items-center gap-2 font-serif text-2xl">
          <SpinnerGapIcon className="h-5 w-5 animate-spin text-muted-foreground" />
          {status === "submitting" ? copy.uploading : copy.finding}
        </p>
        <p className="mx-auto mt-2 max-w-sm text-muted-foreground text-sm leading-6">
          {description}
        </p>
      </div>
    </div>
  );
}

export function LayerizeResultPanel({
  locale,
  canCancel,
  cancelling,
  cancellationRequested,
  error,
  hasEdits,
  isContinuing,
  layers,
  modelLabel,
  onCancel,
  onContinue,
  onDownload,
  onLayerChange,
  onReset,
  status,
  taskId,
}: Props) {
  const [isDownloadingArchive, setIsDownloadingArchive] = useState(false);
  const [archiveMessage, setArchiveMessage] = useState<string | null>(null);
  const copy = layerizePreviewCopy[locale];
  const isLoading = status === "submitting" || status === "polling";
  let cancelLabel: string = copy.cancel;
  if (cancellationRequested) cancelLabel = copy.cancellationRequested;
  else if (cancelling) cancelLabel = copy.cancelling;

  const handleDownloadAll = async () => {
    onDownload();
    setIsDownloadingArchive(true);
    setArchiveMessage(null);
    try {
      const result = await downloadLayerArchive(layers, { model: modelLabel });
      if (result.failedCount > 0) {
        setArchiveMessage(`${result.failedCount} ${copy.zipPartial}`);
      }
    } catch (downloadError) {
      setArchiveMessage(downloadError instanceof Error ? downloadError.message : copy.zipFailed);
    } finally {
      setIsDownloadingArchive(false);
    }
  };

  let headerAction = null;
  if (status === "polling" && taskId) {
    headerAction = (
      <div className="flex items-center gap-2">
        <span className="font-mono text-muted-foreground text-xs" title={taskId}>
          Task {taskId.slice(0, 8)}
        </span>
        {canCancel || cancellationRequested ? (
          <button
            className="inline-flex h-9 shrink-0 items-center rounded-full border border-black/8 px-3.5 font-medium text-xs transition hover:bg-black/4 disabled:opacity-60"
            disabled={cancelling || cancellationRequested}
            onClick={onCancel}
            type="button"
          >
            {cancelLabel}
          </button>
        ) : null}
      </div>
    );
  } else if (layers.length > 0) {
    headerAction = (
      <div className="flex flex-wrap gap-2">
        <button
          className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-black/8 px-3.5 font-medium text-xs transition hover:bg-black/4 disabled:opacity-60"
          disabled={isDownloadingArchive}
          onClick={handleDownloadAll}
          type="button"
        >
          {isDownloadingArchive ? (
            <SpinnerGapIcon className="h-4 w-4 animate-spin" />
          ) : (
            <FileZipIcon className="h-4 w-4" />
          )}
          {isDownloadingArchive ? copy.downloadingAll : copy.downloadAll}
        </button>
        <button
          className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-primary px-3.5 font-medium text-primary-foreground text-xs disabled:opacity-60"
          disabled={isContinuing}
          onClick={onContinue}
          type="button"
        >
          {isContinuing ? <SpinnerGapIcon className="h-4 w-4 animate-spin" /> : null}
          {isContinuing ? copy.continuing : copy.continueInCanvas}
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col rounded-2xl border border-black/6 bg-[#f7f6f4] p-4 sm:p-5">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-semibold text-sm">
          <StackSimpleIcon className="h-4 w-4 text-muted-foreground" />
          {copy.separatedLayers}
          {layers.length > 0 ? (
            <span className="rounded-full bg-primary px-2 py-0.5 font-bold text-[0.65rem] text-primary-foreground">
              {layers.length}
            </span>
          ) : null}
        </p>
        {headerAction}
      </div>

      <div className="mt-4 flex-1">
        {isLoading ? <LoadingLayers copy={copy} modelLabel={modelLabel} status={status} /> : null}

        {!isLoading && layers.length === 0 ? (
          <div className="public-tool-preview grid place-items-center rounded-xl border border-black/8 border-dashed bg-white px-6 text-center">
            <div className="max-w-sm">
              {error ? (
                <WarningCircleIcon className="mx-auto h-10 w-10 text-red-500" />
              ) : (
                <ImageSquareIcon className="mx-auto h-10 w-10 text-muted-foreground" />
              )}
              <p className="mt-4 font-serif text-2xl">
                {error ? copy.failedTitle : copy.emptyTitle}
              </p>
              <p className="mt-2 text-muted-foreground text-sm leading-6">
                {error || copy.emptyBody}
              </p>
            </div>
          </div>
        ) : null}

        {!isLoading && layers.length > 0 ? (
          <LayerizePreview
            hasEdits={hasEdits}
            layers={layers}
            locale={locale}
            onDownload={onDownload}
            onLayerChange={onLayerChange}
            onReset={onReset}
          />
        ) : null}
      </div>

      {archiveMessage ? (
        <p className="mt-4 text-amber-200 text-xs leading-5">{archiveMessage}</p>
      ) : null}
    </div>
  );
}
