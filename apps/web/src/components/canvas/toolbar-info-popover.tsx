import type { ImageMeta } from "@/lib/image-assets";
import { cn } from "@/lib/utils";
import { InfoIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";

function formatRelativeTime(
  ts: number,
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  const d = Date.now() - ts;
  const m = Math.floor(d / 60000);
  if (m < 1) return t("info.relativeTime.justNow");
  if (m < 60) return t("info.relativeTime.minutesAgo", { count: m });
  const h = Math.floor(d / 3600000);
  if (h < 24) return t("info.relativeTime.hoursAgo", { count: h });
  return t("info.relativeTime.daysAgo", { count: Math.floor(d / 86400000) });
}

const InfoRow = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex items-start justify-between">
    <span className="text-xs text-muted-foreground">{label}</span>
    <span className="text-xs font-medium text-foreground">{children}</span>
  </div>
);

export function InfoPopover({
  meta,
  isVideo,
  showInfo,
  hoverTimerRef,
  onShow,
  onHide,
  buttonClassName,
}: {
  meta: ImageMeta | null | undefined;
  isVideo: boolean;
  showInfo: boolean;
  hoverTimerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
  onShow: () => void;
  onHide: () => void;
  buttonClassName?: string;
}) {
  const { t } = useTranslation("canvas");

  return (
    <div
      className="relative"
      onMouseEnter={() => {
        if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
        onShow();
      }}
      onMouseLeave={() => {
        hoverTimerRef.current = setTimeout(onHide, 150);
      }}
    >
      <button
        type="button"
        className={cn(
          `flex h-9 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
            showInfo
              ? "bg-accent text-foreground"
              : "text-muted-foreground hover:bg-accent/80 hover:text-foreground"
          }`,
          buttonClassName,
        )}
      >
        <InfoIcon className="h-4 w-4" />
        <span>{t("info.button")}</span>
      </button>

      {showInfo && (
        <div className="absolute left-full top-1/2 ml-2 w-64 -translate-y-1/2 overflow-hidden rounded-[12px] border border-border/80 bg-popover/75 shadow-[0_14px_30px_rgba(0,0,0,0.35)] backdrop-blur-md animate-in fade-in-0 zoom-in-95">
          <div className="border-b border-border/80 px-3.5 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground/80">
              {isVideo ? t("info.videoInfo") : t("info.imageInfo")}
            </p>
          </div>
          <div className="space-y-2 px-3.5 py-2.5">
            <InfoRow label={t("info.type")}>
              {isVideo ? t("info.types.video") : t("info.types.image")}
            </InfoRow>
            <InfoRow label={t("info.source")}>
              {meta?.source === "ai-generated"
                ? t("info.sources.aiGenerated")
                : t("info.sources.uploaded")}
            </InfoRow>
            {meta?.source === "ai-generated" && meta.modelName && (
              <InfoRow label={t("info.model")}>{meta.modelName}</InfoRow>
            )}
            {meta?.originalWidth && meta?.originalHeight && (
              <InfoRow label={t("info.resolution")}>
                {meta.originalWidth} × {meta.originalHeight}
              </InfoRow>
            )}
            {meta?.source === "ai-generated" && meta.aspectRatio && (
              <InfoRow label={t("info.aspectRatio")}>{meta.aspectRatio}</InfoRow>
            )}
            {meta?.source === "ai-generated" && meta.generatedAt && (
              <InfoRow label={t("info.generatedAt")}>
                {formatRelativeTime(meta.generatedAt, t)}
              </InfoRow>
            )}
            {meta?.source === "ai-generated" && meta.prompt && (
              <div className="border-t border-border/80 pt-2.5">
                <span className="mb-1 block text-xs text-muted-foreground">{t("info.prompt")}</span>
                <p className="line-clamp-4 text-xs leading-relaxed text-foreground">
                  {meta.prompt}
                </p>
              </div>
            )}
            {!meta && <p className="text-xs text-muted-foreground">{t("info.empty")}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
