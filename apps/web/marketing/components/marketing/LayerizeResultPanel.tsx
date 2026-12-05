import {
  FileZipIcon,
  ImageSquareIcon,
  StackSimpleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import { BerryonLoader, Skeleton } from "@/components/common/berryon-loader";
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
    <div className="public-tool-preview px-3 py-10 text-center">
      <div className="grid justify-items-center gap-5">
        <div className="mx-auto grid grid-cols-3 items-center gap-2">
          {[0, 1, 2].map((index) => (
            <Skeleton
              as="span"
              className="block h-20 w-16 rounded-lg border border-border"
              key={index}
            />
          ))}
        </div>
        <div>
          <BerryonLoader
            size="region"
            label={status === "submitting" ? copy.uploading : copy.finding}
          />
          <p className="mx-auto mt-2 max-w-sm text-muted-foreground text-sm leading-6">
            {description}
          </p>
        </div>
      </div>
    </div>
  );
}

// Stack the two translations so the button keeps its width while the label changes.
function ActionLabel({ busy, idle, pending }: { busy: boolean; idle: string; pending: string }) {
  return (
    <span className="inline-grid">
      <span className={busy ? "invisible col-start-1 row-start-1" : "col-start-1 row-start-1"}>
        {idle}
      </span>
      <span className={busy ? "col-start-1 row-start-1" : "invisible col-start-1 row-start-1"}>
        {pending}
      </span>
    </span>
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
          aria-label={isDownloadingArchive ? copy.downloadingAll : copy.downloadAll}
          aria-busy={isDownloadingArchive}
          disabled={isDownloadingArchive}
          onClick={handleDownloadAll}
          type="button"
        >
          {isDownloadingArchive ? (
            <BerryonLoader size="inline" label={copy.downloadingAll} />
          ) : (
            <FileZipIcon className="h-4 w-4" />
          )}
          <ActionLabel
            busy={isDownloadingArchive}
            idle={copy.downloadAll}
            pending={copy.downloadingAll}
          />
        </button>
        <button
          className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-primary px-3.5 font-medium text-primary-foreground text-xs disabled:opacity-60"
          aria-busy={isContinuing}
          disabled={isContinuing}
          onClick={onContinue}
          type="button"
        >
          <span aria-hidden="true" className="inline-flex size-4">
            {isContinuing && <BerryonLoader size="inline" label={copy.continuing} />}
          </span>
          <ActionLabel busy={isContinuing} idle={copy.continueInCanvas} pending={copy.continuing} />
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
