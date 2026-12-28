import { ArrowClockwiseIcon, PencilSimpleIcon, WarningIcon, XIcon } from "@phosphor-icons/react";
import { mergeAttributes, Node as TiptapNode } from "@tiptap/core";
import { type NodeViewProps, NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react";
import { createContext, type ReactNode, useContext } from "react";
import { useTranslation } from "react-i18next";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useSketchReferencePreview } from "./use-sketch-reference-preview";

export type ComposerReferenceUploadState = "uploading" | "ready" | "failed";

export interface ComposerReferenceAttrs {
  id: string;
  url: string;
  uploadedUrl: string;
  label: string;
  pending: boolean;
  uploadState: ComposerReferenceUploadState;
}

function referenceText(attrs: ComposerReferenceAttrs) {
  return `@${attrs.label}`;
}

export interface ComposerReferenceDisplay {
  icon?: ReactNode;
  src?: string | null;
  missing?: boolean;
  onRetry?: () => void;
}

export const ComposerReferenceDisplays = createContext<
  ((id: string) => ComposerReferenceDisplay | undefined) | null
>(null);

function ComposerReferenceNodeView({ node, deleteNode }: NodeViewProps) {
  const attrs = node.attrs as ComposerReferenceAttrs;
  const display = useContext(ComposerReferenceDisplays)?.(attrs.id);
  return (
    <NodeViewWrapper as="span" contentEditable={false}>
      <ComposerReferenceChip attrs={attrs} onRemove={deleteNode} display={display} />
    </NodeViewWrapper>
  );
}

export function ComposerReferenceChip({
  attrs,
  onRemove,
  display,
}: {
  attrs: ComposerReferenceAttrs;
  onRemove: () => void;
  display?: ComposerReferenceDisplay;
}) {
  const { t } = useTranslation("canvas");
  const sketchPreview = useSketchReferencePreview(attrs.id);
  const src = display?.src || sketchPreview || attrs.uploadedUrl || attrs.url;
  const isUploading = attrs.uploadState === "uploading";
  const isFailed = attrs.uploadState === "failed";

  return (
    <span
      contentEditable={false}
      data-composer-reference={attrs.id}
      data-pending={attrs.pending ? "true" : "false"}
      className={cn(
        "group relative inline-flex h-7 max-w-[156px] cursor-pointer select-none items-center gap-1 rounded-[9px] border py-0.5 pr-2 pl-0.5 align-middle text-sm transition-[background-color,border-color,opacity] hover:border-border hover:bg-accent/60",
        attrs.pending
          ? "border-border/50 bg-muted/35 text-muted-foreground opacity-55"
          : "border-border/80 bg-background/90 text-foreground",
        isFailed && "border-destructive/55 text-destructive opacity-100",
        display?.missing && "border-dashed text-muted-foreground opacity-60",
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
                    preset="tiny"
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  (display?.icon ?? <PencilSimpleIcon className="h-3.5 w-3.5" />)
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
      {isFailed && display?.onRetry ? (
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={display.onRetry}
          className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-foreground hover:bg-accent"
          aria-label={t("chat.retryAction")}
        >
          <ArrowClockwiseIcon className="h-3.5 w-3.5" />
        </button>
      ) : null}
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
    </span>
  );
}

export const ComposerReferenceNode = TiptapNode.create({
  name: "composerReference",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      id: { default: "" },
      url: { default: "" },
      uploadedUrl: { default: "" },
      label: { default: "" },
      pending: { default: false },
      uploadState: { default: "ready" },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-composer-reference]" }];
  },

  renderHTML({ HTMLAttributes }) {
    const attrs = HTMLAttributes as ComposerReferenceAttrs;
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-composer-reference": attrs.id,
        "data-pending": attrs.pending ? "true" : "false",
      }),
      referenceText(attrs),
    ];
  },

  renderText({ node }) {
    return referenceText(node.attrs as ComposerReferenceAttrs);
  },

  addNodeView() {
    return ReactNodeViewRenderer(ComposerReferenceNodeView, {
      className: "inline-block pr-1 pl-0.5 align-middle",
    });
  },
});
