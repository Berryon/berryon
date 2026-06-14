import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  CursorClickIcon,
  ImagesIcon,
  PlusIcon,
  SpinnerGapIcon,
  UploadSimpleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { Editor, TLShapeId } from "tldraw";
import type { RefImage } from "./reference-image-row";

export const MAX_AGENT_REFERENCE_IMAGES = 8;

export function isBlobReference(ref: RefImage): boolean {
  return ref.src.startsWith("blob:");
}

export function addReferenceImages(current: RefImage[], next: RefImage[]): RefImage[] {
  const merged = [...current];
  for (const ref of next) {
    if (merged.length >= MAX_AGENT_REFERENCE_IMAGES) break;
    if (merged.some((item) => item.id === ref.id || item.src === ref.src)) continue;
    merged.push(ref);
  }
  return merged;
}

export function findReferenceImageIndex(current: RefImage[], target: RefImage): number {
  return current.findIndex(
    (ref) =>
      ref.id === target.id ||
      ref.src === target.src ||
      (Boolean(ref.uploadedSrc) && ref.uploadedSrc === target.uploadedSrc),
  );
}

function createCanvasReferenceImage(editor: Editor, shapeId: string): RefImage | null {
  const shape = editor.getShape(shapeId as TLShapeId);
  if (!shape || shape.type !== "image") return null;

  const assetId = (shape.props as { assetId?: string }).assetId;
  const asset = assetId ? editor.getAsset(assetId as Parameters<Editor["getAsset"]>[0]) : null;
  const src = asset?.props && typeof asset.props.src === "string" ? asset.props.src : null;
  if (!src) return null;

  return {
    id: `canvas-${shape.id}`,
    src,
    uploadedSrc: src,
    locked: false,
    status: "ready",
  };
}

export function getSelectedCanvasReferenceImages(editor: Editor): RefImage[] {
  return editor
    .getSelectedShapeIds()
    .map((shapeId) => createCanvasReferenceImage(editor, String(shapeId)))
    .filter((ref): ref is RefImage => Boolean(ref));
}

export function ReferenceChip({
  refImage,
  onRemove,
}: {
  refImage: RefImage;
  onRemove: (id: string) => void;
}) {
  const { t } = useTranslation("canvas");
  const isUploading = refImage.status === "uploading";
  return (
    <span className="group relative inline-flex shrink-0">
      <Tooltip delayDuration={200}>
        <TooltipTrigger asChild>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-background/80 py-0.5 pr-3 pl-0.5 text-xs text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)]">
            <span className="relative h-5 w-5 shrink-0 overflow-hidden rounded-full bg-muted">
              <OptimizedCdnImage
                src={refImage.src}
                preset="tiny"
                alt={t("chat.referenceImageLabel")}
                className="h-full w-full object-cover"
                loading="lazy"
                decoding="async"
              />
              {isUploading ? (
                <span className="absolute inset-0 flex items-center justify-center bg-background/75">
                  <SpinnerGapIcon className="h-3 w-3 animate-spin text-muted-foreground" />
                </span>
              ) : null}
            </span>
            <span className="font-medium">{t("chat.referenceImageLabel")}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent
          side="top"
          sideOffset={8}
          className="z-[300] overflow-hidden rounded-xl border border-border/80 bg-popover p-0 shadow-lg"
        >
          <OptimizedCdnImage
            src={refImage.src}
            preset="small"
            alt={t("chat.referenceImageLabel")}
            className="h-32 w-32 object-cover"
            loading="lazy"
            decoding="async"
          />
        </TooltipContent>
      </Tooltip>
      <button
        type="button"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onRemove(refImage.id);
        }}
        className="-right-1 -top-1 absolute flex h-4 w-4 items-center justify-center rounded-full border border-border/80 bg-popover text-muted-foreground opacity-0 shadow-sm transition-opacity hover:bg-accent hover:text-foreground focus:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring group-focus-within:opacity-100 group-hover:opacity-100"
        aria-label={t("chat.removeReferenceImage")}
      >
        <XIcon className="h-2.5 w-2.5" weight="bold" />
      </button>
    </span>
  );
}

export function ComposerReferenceMenu({
  disabled,
  canUseSelectedCanvasImages,
  onUpload,
  onPickFromCanvas,
  onUseSelectedCanvasImages,
}: {
  disabled: boolean;
  canUseSelectedCanvasImages: boolean;
  onUpload: () => void;
  onPickFromCanvas: () => void;
  onUseSelectedCanvasImages: () => void;
}) {
  const { t } = useTranslation("canvas");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-background/85 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-40"
          aria-label={t("chat.addReference")}
        >
          <PlusIcon className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" sideOffset={8} className="z-[300] w-52">
        <DropdownMenuItem onClick={onUpload}>
          <UploadSimpleIcon className="h-4 w-4" />
          {t("chat.uploadReference")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onPickFromCanvas}>
          <CursorClickIcon className="h-4 w-4" />
          {t("chat.pickCanvasReference")}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!canUseSelectedCanvasImages}
          onClick={onUseSelectedCanvasImages}
        >
          <ImagesIcon className="h-4 w-4" />
          {t("chat.useSelectedCanvasReferences")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
