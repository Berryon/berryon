import { XIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { AssetUploadProgress } from "@/components/assets/asset-upload-guard";
import { BarButton } from "@/components/canvas/canvas-toolbar-parts";

export function NodeFlowUploadStatus({
  progress,
  onCancel,
}: {
  progress: Readonly<AssetUploadProgress>;
  onCancel: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const { total, fileName, processing } = progress;
  const current = Math.min(progress.completed + 1, total);
  const percent = Math.floor(progress.fraction * 100);
  return (
    <div
      data-canvas-chrome
      data-flow-upload-status
      className="pointer-events-auto flex h-11 w-[300px] max-w-[calc(100vw-24px)] items-center gap-2 rounded-full border border-border/80 bg-popover/90 pr-1 pl-4 shadow-[0_12px_32px_rgba(0,0,0,0.32)] backdrop-blur-xl"
    >
      <span role="status" className="sr-only">
        {processing && current === total
          ? t("workbench.uploadStatus.processing")
          : t("workbench.uploadStatus.announce", {
              current,
              total,
              name: fileName,
              interpolation: { escapeValue: false },
            })}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div aria-hidden="true" className="flex items-center gap-2 text-xs">
          <span className="min-w-0 flex-1 truncate text-foreground" title={fileName}>
            {fileName}
          </span>
          {total > 1 && (
            <span className="shrink-0 text-muted-foreground tabular-nums">
              {current}/{total}
            </span>
          )}
          <span className="shrink-0 text-muted-foreground tabular-nums">
            {processing ? t("workbench.uploadStatus.processing") : `${percent}%`}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={t("workbench.uploadStatus.progress")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-0.5 overflow-hidden rounded-full bg-border"
        >
          <div
            className="h-full rounded-full bg-foreground transition-[width] duration-200 ease-out motion-reduce:transition-none"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
      <BarButton
        label={t("workbench.uploadStatus.cancel")}
        className="w-9 shrink-0"
        onClick={onCancel}
      >
        <XIcon className="h-4 w-4" />
      </BarButton>
    </div>
  );
}
