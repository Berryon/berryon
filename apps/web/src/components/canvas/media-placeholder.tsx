import { ImageIcon, VideoCameraIcon } from "@phosphor-icons/react";
import type { CSSProperties, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { BerryOrbit } from "@/components/common/berryon-loader";

export interface MediaPlaceholderProps {
  mediaType: "image" | "video";
  status: "draft" | "generating" | "queued" | "loading" | "uploading";
  frameWidth: number | string;
  frameHeight: number | string;
  queuePosition?: number | null;
  progressFraction?: number;
  detail?: ReactNode;
  label?: string;
  zoomStable?: boolean;
}

const ZOOM_STABLE_ROW: CSSProperties = {
  right: "auto",
  width: "calc((100% - 20px) * var(--canvas-zoom, 1))",
  transform: "scale(var(--canvas-inv-zoom, 1))",
  transformOrigin: "bottom left",
};

export function MediaPlaceholder({
  mediaType,
  status,
  frameWidth,
  frameHeight,
  queuePosition,
  progressFraction,
  detail,
  label,
  zoomStable = false,
}: MediaPlaceholderProps) {
  const { t, i18n } = useTranslation("canvas");
  const isVideo = mediaType === "video";
  const Icon = isVideo ? VideoCameraIcon : ImageIcon;
  const fraction =
    (status === "generating" || status === "uploading") &&
    progressFraction !== undefined &&
    Number.isFinite(progressFraction)
      ? Math.max(0, Math.min(1, progressFraction))
      : undefined;
  let statusDetail = detail;
  if (!statusDetail && status === "queued" && queuePosition != null) {
    statusDetail = t("rail.taskDetail.queuePosition", { position: queuePosition + 1 });
  } else if (!statusDetail && fraction !== undefined) {
    statusDetail = new Intl.NumberFormat(i18n.resolvedLanguage, { style: "percent" }).format(
      fraction,
    );
  }

  return (
    <div
      className="berry-media relative overflow-hidden rounded-xl"
      style={{ width: frameWidth, height: frameHeight }}
    >
      {status === "draft" ? (
        <>
          <span className="absolute top-3 left-3 text-[11px] opacity-60">
            {t(isVideo ? "mediaMode.video" : "mediaMode.image")}
          </span>
          <div className="flex h-full flex-col items-center justify-center gap-2 p-3 text-center">
            <Icon size={28} weight="regular" />
            <div className="text-sm font-medium">
              {t(isVideo ? "rail.copy.videoDraft" : "rail.copy.imageDraft")}
            </div>
            <div className="max-w-56 text-xs leading-5 opacity-70">
              {t(isVideo ? "rail.copy.videoNext" : "rail.copy.imageNext")}
            </div>
          </div>
        </>
      ) : (
        <>
          {status !== "loading" && <div className="berry-media-veil" />}
          <div
            className="absolute inset-x-2.5 bottom-2.5 flex items-center gap-[7px] text-[11px]"
            style={zoomStable ? ZOOM_STABLE_ROW : undefined}
          >
            <BerryOrbit />
            <span className="font-medium opacity-90">{label ?? t(statusLabels[status])}</span>
            {statusDetail && (
              <span className="ml-auto text-right tabular-nums opacity-65">{statusDetail}</span>
            )}
          </div>
          {fraction !== undefined && (
            <div
              className="berry-media-progress absolute bottom-0 left-0 opacity-70"
              style={{ width: `${fraction * 100}%` }}
            />
          )}
        </>
      )}
    </div>
  );
}

const statusLabels = {
  generating: "rail.taskPhases.waiting_provider",
  queued: "rail.taskStatuses.queued",
  uploading: "rail.taskPhases.uploading_inputs",
  loading: "common:status.loaderLabel",
} as const;
