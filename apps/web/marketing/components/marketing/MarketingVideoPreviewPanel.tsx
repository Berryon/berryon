import type { VideoResolution } from "@repo/shared";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { marketingAssetUrl } from "../../lib/marketing-assets";

export type MarketingVideoPreview = { alt: string; poster?: string; src: string };

type Props = {
  active: boolean;
  activePreview: MarketingVideoPreview | undefined;
  busyLabel: string;
  configName: string;
  downloadLabel: string;
  emptyLabel: string;
  resolution: VideoResolution | undefined;
  resultUrl: string | undefined;
  submitting: boolean;
};

/** Right-hand preview/result column of the video workbench. */
export function MarketingVideoPreviewPanel({
  active,
  activePreview,
  busyLabel,
  configName,
  downloadLabel,
  emptyLabel,
  resolution,
  resultUrl,
  submitting,
}: Props) {
  return (
    <div className="min-w-0">
      <div
        aria-live="polite"
        className="public-tool-preview relative overflow-hidden rounded-[1.35rem] bg-black"
      >
        {resultUrl ? (
          <video
            className="public-tool-media"
            controls
            muted
            playsInline
            preload="metadata"
            src={resultUrl}
          />
        ) : activePreview && !active && !submitting ? (
          <video
            aria-label={activePreview.alt}
            className="public-tool-media"
            controls
            muted
            playsInline
            poster={activePreview.poster ? marketingAssetUrl(activePreview.poster) : undefined}
            preload={activePreview.poster ? "none" : "metadata"}
            src={marketingAssetUrl(activePreview.src)}
          />
        ) : (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-white/65 [&_.berry-loader-copy]:text-current">
            {active || submitting ? <BerryonLoader size="region" label={busyLabel} /> : emptyLabel}
          </div>
        )}
        <div className="pointer-events-none absolute top-4 left-4 rounded-full bg-black/65 px-3 py-1.5 text-white text-xs backdrop-blur">
          {configName}
          {resolution ? ` · ${resolution}` : ""}
        </div>
      </div>
      {resultUrl ? (
        <a
          className="mt-4 inline-block text-sm underline"
          href={resultUrl}
          rel="noreferrer"
          target="_blank"
        >
          {downloadLabel}
        </a>
      ) : null}
    </div>
  );
}
