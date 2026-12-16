import { CheckIcon, CopyIcon, InfoIcon, XIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { normalizeAspectRatio } from "@/lib/aspect-ratio";
import type { ImageMeta } from "@/lib/image-assets";
import { cn } from "@/lib/utils";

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

function formatResolutionValue(meta: ImageMeta, isVideo: boolean): string | null {
  if (!meta.originalWidth || !meta.originalHeight) {
    return null;
  }

  const dimensions = `${meta.originalWidth} × ${meta.originalHeight}`;
  if (isVideo && meta.resolution) {
    return `${meta.resolution} · ${dimensions}`;
  }

  return dimensions;
}

const InfoRow = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex items-start justify-between gap-3">
    <span className="text-xs text-muted-foreground">{label}</span>
    <span className="text-xs font-medium text-foreground">{children}</span>
  </div>
);

function PromptSection({ prompt }: { prompt: string }) {
  const { t } = useTranslation("canvas");
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      toast.success(t("info.promptCopied"));
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard API can fail in insecure contexts; fall back silently
    }
  };

  return (
    <div className="border-t border-border/80 pt-2.5">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{t("info.prompt")}</span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={t("info.copyPrompt")}
          title={t("info.copyPrompt")}
          className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground"
        >
          {copied ? <CheckIcon className="h-3.5 w-3.5" /> : <CopyIcon className="h-3.5 w-3.5" />}
        </button>
      </div>
      <p className="max-h-40 overflow-auto whitespace-pre-wrap text-xs leading-relaxed text-foreground">
        {prompt}
      </p>
    </div>
  );
}

export function InfoPopover({
  meta,
  isVideo,
  showInfo,
  onToggle,
  onClose,
  placement = "left",
}: {
  meta: ImageMeta | null | undefined;
  isVideo: boolean;
  showInfo: boolean;
  onToggle: () => void;
  onClose: () => void;
  placement?: "left" | "below";
}) {
  const { t } = useTranslation("canvas");
  const resolutionValue = meta ? formatResolutionValue(meta, isVideo) : null;

  // "left": popover anchored to the right edge of the button, expanding leftward
  // "below": popover drops below the button
  const panelPositionClass =
    placement === "below" ? "left-0 top-full mt-1.5 w-64" : "right-full top-0 mr-1.5 w-64";

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-label={t("info.button")}
        title={t("info.button")}
        className={cn(
          "flex h-8 w-8 items-center justify-center rounded border border-border/80 bg-popover/95 backdrop-blur-md transition-colors",
          showInfo
            ? "text-foreground shadow-[0_0_0_1px_hsl(var(--border))]"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        <InfoIcon className="h-4 w-4" />
      </button>

      {showInfo && (
        <section
          aria-label={isVideo ? t("info.videoInfo") : t("info.imageInfo")}
          className={cn(
            "absolute overflow-hidden rounded-[12px] border border-border/80 bg-popover/95 shadow-[0_14px_30px_rgba(0,0,0,0.45)] backdrop-blur-md animate-in fade-in-0 zoom-in-95",
            panelPositionClass,
          )}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2 border-b border-border/80 px-3.5 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground/80">
              {isVideo ? t("info.videoInfo") : t("info.imageInfo")}
            </p>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("info.close")}
              title={t("info.close")}
              className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground"
            >
              <XIcon className="h-3.5 w-3.5" />
            </button>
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
            {meta?.source === "ai-generated" && meta.moodboard ? (
              <>
                <InfoRow label={t("info.moodboard")}>{meta.moodboard.name}</InfoRow>
                {meta.moodboard.appliedReferenceImages.length > 0 ? (
                  <InfoRow label={t("info.moodboardRefs")}>
                    {t("info.moodboardRefsCount", {
                      count: meta.moodboard.appliedReferenceImages.length,
                    })}
                  </InfoRow>
                ) : null}
              </>
            ) : null}
            {resolutionValue && <InfoRow label={t("info.resolution")}>{resolutionValue}</InfoRow>}
            {meta?.source === "ai-generated" && meta.aspectRatio && (
              <InfoRow label={t("info.aspectRatio")}>
                {normalizeAspectRatio(meta.aspectRatio)}
              </InfoRow>
            )}
            {meta?.source === "ai-generated" && meta.generatedAt && (
              <InfoRow label={t("info.generatedAt")}>
                {formatRelativeTime(meta.generatedAt, t)}
              </InfoRow>
            )}
            {meta?.source === "ai-generated" && meta.prompt && (
              <PromptSection prompt={meta.prompt} />
            )}
            {!meta && <p className="text-xs text-muted-foreground">{t("info.empty")}</p>}
          </div>
        </section>
      )}
    </div>
  );
}
