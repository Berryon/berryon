import { DownloadSimple, FilmSlate } from "@phosphor-icons/react";
import type { VideoResolution } from "@repo/shared";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { PublicStageViewfinder } from "@/components/public/public-stage-viewfinder";
import { marketingAssetUrl } from "../../lib/marketing-assets";

export type MarketingVideoPreview = { alt: string; poster?: string; src: string };

type Props = {
  active: boolean;
  activePreview: MarketingVideoPreview | undefined;
  aspectRatio?: string;
  busyLabel: string;
  configName: string;
  downloadLabel: string;
  emptyLabel: string;
  previewStatusLabel?: string;
  readyStatusLabel?: string;
  resolution: VideoResolution | undefined;
  resultUrl: string | undefined;
  submitting: boolean;
  succeededStatusLabel?: string;
};

function resolveVideoStageStatus(props: {
  active: boolean;
  activePreview: MarketingVideoPreview | undefined;
  busyLabel: string;
  previewStatusLabel: string;
  readyStatusLabel: string;
  resultUrl: string | undefined;
  submitting: boolean;
  succeededStatusLabel: string;
}) {
  if (props.resultUrl) {
    return { dotClass: "bg-emerald-400", label: props.succeededStatusLabel };
  }
  if (props.active || props.submitting) {
    return { dotClass: "animate-pulse bg-amber-400", label: props.busyLabel };
  }
  if (props.activePreview) {
    return { dotClass: "bg-white/45", label: props.previewStatusLabel };
  }
  return { dotClass: "bg-white/35", label: props.readyStatusLabel };
}

/** Right-hand dark studio stage of the unified video workbench. */
export function MarketingVideoPreviewPanel({
  active,
  activePreview,
  aspectRatio,
  busyLabel,
  configName,
  downloadLabel,
  emptyLabel,
  previewStatusLabel = "Preview",
  readyStatusLabel = "Ready",
  resolution,
  resultUrl,
  submitting,
  succeededStatusLabel = "Done",
}: Props) {
  const specLabel = [configName, resolution, aspectRatio].filter(Boolean).join(" · ");
  const stageStatus = resolveVideoStageStatus({
    active,
    activePreview,
    busyLabel,
    previewStatusLabel,
    readyStatusLabel,
    resultUrl,
    submitting,
    succeededStatusLabel,
  });

  let mediaContent = (
    <PublicStageViewfinder aspectRatio={aspectRatio ?? "16:9"} label={emptyLabel} tone="dark" />
  );
  if (resultUrl) {
    mediaContent = (
      <video
        className="max-h-full max-w-full rounded-xl object-contain"
        controls
        muted
        playsInline
        preload="metadata"
        src={resultUrl}
      />
    );
  } else if (activePreview && !active && !submitting) {
    mediaContent = (
      <video
        aria-label={activePreview.alt}
        className="max-h-full max-w-full rounded-xl object-contain"
        controls
        muted
        playsInline
        poster={activePreview.poster ? marketingAssetUrl(activePreview.poster) : undefined}
        preload={activePreview.poster ? "none" : "metadata"}
        src={marketingAssetUrl(activePreview.src)}
      />
    );
  } else if (active || submitting) {
    mediaContent = (
      <div className="flex items-center justify-center p-6 text-center text-sm text-white/75 [&_.berry-loader-copy]:text-current">
        <BerryonLoader size="region" label={busyLabel} />
      </div>
    );
  }

  return (
    <div aria-live="polite" className="public-model-stage public-model-stage--dark">
      <div className="flex shrink-0 items-center justify-between gap-3 border-white/[0.08] border-b px-4 py-3">
        <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-white/[0.08] px-2.5 py-1 font-medium text-white/90 text-xs">
          <FilmSlate className="h-3.5 w-3.5 shrink-0 text-white/70" />
          <span className="truncate">{specLabel}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-white/75 text-xs capitalize">
          <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${stageStatus.dotClass}`} />
          {stageStatus.label}
        </span>
      </div>

      <div className="public-model-stage-media">
        <div className="public-model-stage-media-inner">{mediaContent}</div>
      </div>

      {resultUrl ? (
        <div className="flex shrink-0 items-center justify-end gap-3 border-white/[0.08] border-t bg-white/[0.03] px-4 py-3">
          <a
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 font-semibold text-xs text-zinc-950 transition-opacity hover:opacity-90"
            href={resultUrl}
            rel="noreferrer"
            target="_blank"
          >
            <DownloadSimple className="h-3.5 w-3.5 shrink-0" />
            {downloadLabel}
          </a>
        </div>
      ) : null}
    </div>
  );
}
