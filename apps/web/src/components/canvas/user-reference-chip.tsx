import { FileTextIcon, ImageIcon, VideoCameraIcon } from "@phosphor-icons/react";
import type { AgentMessageSegment } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import { useBrokenMedia } from "@/hooks/use-broken-media";

type ReferenceSegment = Extract<AgentMessageSegment, { type: "references" }>;
type ReferenceItem = ReferenceSegment["items"][number];

export function UserReferenceChip({ item }: { item: ReferenceItem }) {
  const { t } = useTranslation("canvas");
  const label = item.label || t("chat.referenceImageLabel");
  const isVideo = item.mediaType === "video";
  const { src: imageUrl, onError } = useBrokenMedia(
    item.mediaType === "image" ? item.url : undefined,
  );
  const FallbackIcon = isVideo
    ? VideoCameraIcon
    : item.mediaType === "image"
      ? ImageIcon
      : FileTextIcon;

  return (
    <span
      data-user-reference-chip={item.id}
      tabIndex={imageUrl ? 0 : undefined}
      className="group relative mx-0.5 inline-flex h-7 max-w-[156px] items-center gap-1 rounded-[9px] border border-border/80 bg-background/86 py-0.5 pr-2 pl-0.5 align-middle text-foreground text-sm"
    >
      <span className="relative flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-muted">
        {imageUrl ? (
          <OptimizedCdnImage
            src={imageUrl}
            onError={onError}
            preset="tiny"
            alt={label}
            className="h-full w-full object-cover"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <FallbackIcon className="h-3.5 w-3.5 text-muted-foreground" />
        )}
      </span>
      <span className="min-w-0 truncate font-medium">{label}</span>
      {imageUrl ? (
        <span
          data-user-reference-preview
          className="pointer-events-none invisible absolute bottom-[calc(100%+8px)] left-1/2 z-330 h-32 w-32 -translate-x-1/2 overflow-hidden rounded-xl border border-border/80 bg-popover opacity-0 shadow-lg transition-opacity group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100"
        >
          <OptimizedCdnImage
            src={imageUrl}
            preset="small"
            alt={label}
            className="h-full w-full object-cover"
            decoding="async"
          />
        </span>
      ) : null}
    </span>
  );
}
