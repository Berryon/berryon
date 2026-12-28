import {
  ArrowClockwiseIcon,
  ImageIcon,
  PencilSimpleIcon,
  WarningIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useBrokenMedia } from "@/hooks/use-broken-media";
import { cn } from "@/lib/utils";

export type ComposerReferenceUploadState = "uploading" | "ready" | "failed";

export interface ComposerReferenceAttrs {
  id: string;
  url: string;
  uploadedUrl: string;
  label: string;
  pending: boolean;
  uploadState: ComposerReferenceUploadState;
}

export function ComposerReferenceChipView({
  attrs,
  src: source,
  onRemove,
  selected = false,
  disabled = false,
  fallback,
  missing = false,
  onRetry,
  ...props
}: {
  attrs: ComposerReferenceAttrs;
  src: string;
  onRemove: () => void;
  selected?: boolean;
  disabled?: boolean;
  fallback?: ReactNode;
  missing?: boolean;
  onRetry?: () => void;
} & Record<`data-${string}`, string | undefined>) {
  const { t } = useTranslation("canvas");
  const { src, onError } = useBrokenMedia(source);
  const EmptyIcon = source ? ImageIcon : PencilSimpleIcon;
  const isUploading = attrs.uploadState === "uploading";
  const isFailed = attrs.uploadState === "failed";

  return (
    <span
      contentEditable={false}
      data-composer-reference={attrs.id}
      data-pending={attrs.pending ? "true" : "false"}
      {...props}
      className={cn(
        "group relative inline-flex h-7 max-w-[156px] cursor-pointer select-none items-center gap-1 rounded-[9px] border py-0.5 pr-2 pl-0.5 align-middle text-sm transition-[background-color,border-color,opacity] hover:border-border hover:bg-accent/60",
        attrs.pending
          ? "border-border/50 bg-muted/35 text-muted-foreground opacity-55"
          : "border-border/80 bg-background/90 text-foreground",
        isFailed && "border-destructive/55 text-destructive opacity-100",
        missing && "border-dashed text-muted-foreground opacity-60",
        selected && "ring-1 ring-ring",
      )}
    >
      <TooltipProvider delayDuration={0}>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex min-w-0 flex-1 items-center gap-1">
              <span
                aria-busy={isUploading}
                className="relative flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-muted"
              >
                {src ? (
                  <OptimizedCdnImage
                    src={src}
                    onError={onError}
                    preset="tiny"
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  (fallback ?? <EmptyIcon className="h-3.5 w-3.5" />)
                )}
                {isUploading ? (
                  <span className="absolute inset-0 grid place-items-center bg-background/70">
                    <BerryOrbit className="size-3.5" />
                  </span>
                ) : null}
                {isFailed ? (
                  <span className="absolute inset-0 grid place-items-center bg-background/75">
                    <WarningIcon className="h-3.5 w-3.5" />
                  </span>
                ) : null}
              </span>
              <span className="truncate font-medium">{attrs.label}</span>
              <span className="sr-only" aria-live="polite">
                {isUploading && t("uploadOverlay.uploading")}
                {!isUploading && attrs.pending && t("chat.referencePending")}
              </span>
            </span>
          </TooltipTrigger>
          {src ? (
            <TooltipContent
              side="top"
              sideOffset={8}
              collisionPadding={8}
              style={{ zIndex: 330 }}
              className="pointer-events-none rounded-md border border-border/80 bg-popover p-1 shadow-lg"
            >
              <OptimizedCdnImage
                src={src}
                preset="previewCard"
                alt={attrs.label}
                className="block h-auto w-auto max-h-[min(15rem,calc(var(--radix-tooltip-content-available-height)-10px))] max-w-[min(20rem,calc(var(--radix-tooltip-content-available-width)-10px))] object-contain"
                decoding="async"
              />
            </TooltipContent>
          ) : null}
        </Tooltip>
      </TooltipProvider>
      {isFailed && onRetry ? (
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={onRetry}
          className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-foreground hover:bg-accent"
          aria-label={t("chat.retryAction")}
        >
          <ArrowClockwiseIcon className="h-3.5 w-3.5" />
        </button>
      ) : null}
      {!disabled && (
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onRemove();
          }}
          className="-right-1 -top-1 absolute grid h-[17px] w-[17px] place-items-center rounded-full border border-border/80 bg-popover text-muted-foreground opacity-0 shadow-xs transition-opacity hover:bg-accent hover:text-foreground group-hover:opacity-100"
          aria-label={t("chat.removeReferenceImage")}
        >
          <XIcon className="h-2.5 w-2.5" weight="bold" />
        </button>
      )}
    </span>
  );
}
