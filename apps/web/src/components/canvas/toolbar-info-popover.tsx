import type { ImageMeta } from "@/lib/image-assets";
import { InfoIcon } from "@phosphor-icons/react";

function formatRelativeTime(ts: number): string {
  const d = Date.now() - ts;
  const m = Math.floor(d / 60000);
  if (m < 1) return "刚刚";
  if (m < 60) return `${m} 分钟前`;
  const h = Math.floor(d / 3600000);
  if (h < 24) return `${h} 小时前`;
  return `${Math.floor(d / 86400000)} 天前`;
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
}: {
  meta: ImageMeta | null | undefined;
  isVideo: boolean;
  showInfo: boolean;
  hoverTimerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
  onShow: () => void;
  onHide: () => void;
}) {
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
        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
          showInfo ? "bg-muted text-foreground" : "text-foreground hover:bg-muted"
        }`}
      >
        <InfoIcon className="h-4 w-4" />
        <span>信息</span>
      </button>

      {showInfo && (
        <div className="absolute left-full top-1/2 ml-2 w-64 -translate-y-1/2 overflow-hidden rounded-xl border border-white/10 bg-surface shadow-xl animate-in fade-in-0 zoom-in-95">
          <div className="border-b border-border px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {isVideo ? "视频信息" : "图片信息"}
            </p>
          </div>
          <div className="space-y-2.5 px-4 py-3">
            <InfoRow label="类型">{isVideo ? "视频" : "图片"}</InfoRow>
            <InfoRow label="来源">
              {meta?.source === "ai-generated" ? "AI 生成" : "本地上传"}
            </InfoRow>
            {meta?.source === "ai-generated" && meta.modelName && (
              <InfoRow label="模型">{meta.modelName}</InfoRow>
            )}
            {meta?.originalWidth && meta?.originalHeight && (
              <InfoRow label="分辨率">
                {meta.originalWidth} × {meta.originalHeight}
              </InfoRow>
            )}
            {meta?.source === "ai-generated" && meta.aspectRatio && (
              <InfoRow label="比例">{meta.aspectRatio}</InfoRow>
            )}
            {meta?.source === "ai-generated" && meta.generatedAt && (
              <InfoRow label="生成时间">{formatRelativeTime(meta.generatedAt)}</InfoRow>
            )}
            {meta?.source === "ai-generated" && meta.prompt && (
              <div className="border-t border-border pt-2">
                <span className="mb-1 block text-xs text-muted-foreground">Prompt</span>
                <p className="line-clamp-4 text-xs leading-relaxed text-foreground">
                  {meta.prompt}
                </p>
              </div>
            )}
            {!meta && <p className="text-xs text-muted-foreground">暂无信息</p>}
          </div>
        </div>
      )}
    </div>
  );
}
