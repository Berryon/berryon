import {
  AlignBottomIcon,
  AlignCenterHorizontalIcon,
  AlignCenterVerticalIcon,
  AlignLeftIcon,
  AlignRightIcon,
  AlignTopIcon,
  ArrowsHorizontalIcon,
  ArrowsVerticalIcon,
  CaretDownIcon,
  DownloadIcon,
  SquaresFourIcon,
  StackIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { Editor, TLImageShape, TLVideoShape } from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  type AlignDirection,
  applyAlignToSelectedShapes,
  applyAutoLayoutToSelectedShapes,
  applyDistributeToSelectedShapes,
  type DistributeDirection,
} from "@/lib/canvas-auto-layout";
import { downloadFilesAsZip, type FileToDownload } from "@/lib/download-utils";
import { runFlattenShapes } from "@/lib/flatten-shapes-handler";
import type { ImageMeta } from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import { AddToMoodboardDropdown } from "./add-to-moodboard-dropdown";
import { PendingActionLabel } from "./pending-action-label";
import { SelectionLayerMenu } from "./selection-layer-menu";

type MediaShape = TLImageShape | TLVideoShape;

const ALIGN_OPTIONS: {
  direction: AlignDirection;
  labelKey: string;
  icon: typeof AlignLeftIcon;
}[] = [
  { direction: "left", labelKey: "left", icon: AlignLeftIcon },
  { direction: "center-horizontal", labelKey: "centerHorizontal", icon: AlignCenterHorizontalIcon },
  { direction: "right", labelKey: "right", icon: AlignRightIcon },
  { direction: "top", labelKey: "top", icon: AlignTopIcon },
  { direction: "center-vertical", labelKey: "centerVertical", icon: AlignCenterVerticalIcon },
  { direction: "bottom", labelKey: "bottom", icon: AlignBottomIcon },
];

const DISTRIBUTE_OPTIONS: {
  direction: DistributeDirection;
  icon: typeof ArrowsHorizontalIcon;
}[] = [
  { direction: "horizontal", icon: ArrowsHorizontalIcon },
  { direction: "vertical", icon: ArrowsVerticalIcon },
];

interface MultiSelectToolbarProps {
  editor: Editor;
  shapes: MediaShape[];
  position: { x: number; y: number };
  /** Screen area not covered by docked panels/drawers; defaults to the whole canvas viewport. */
  safeViewport?: { x: number; y: number; w: number; h: number };
}

export function MultiSelectToolbar({
  editor,
  shapes,
  position,
  safeViewport,
}: MultiSelectToolbarProps) {
  const { t } = useTranslation("canvas");
  const projectId = useAIStore((s) => s.projectId);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isMerging, setIsMerging] = useState(false);

  const toolbarButtonClassName =
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-[6px] bg-transparent px-3.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground";

  // Merge only makes sense when all selected shapes are images and there are
  // at least two. Videos or uploading placeholders block the action.
  const imageShapes = shapes.filter((s): s is TLImageShape => s.type === "image");
  const moodboardImageIds = imageShapes
    .map((shape) => (shape.meta as unknown as ImageMeta).imageId)
    .filter((imageId): imageId is string => Boolean(imageId));
  const canAddToMoodboard =
    !!projectId &&
    imageShapes.length === shapes.length &&
    moodboardImageIds.length === shapes.length;
  const canMerge =
    !!projectId &&
    shapes.length >= 2 &&
    imageShapes.length === shapes.length &&
    imageShapes.every((s) => {
      const meta = s.meta as unknown as ImageMeta;
      return (
        meta?.source !== "uploading" &&
        meta?.source !== "generating" &&
        meta?.source !== "decomposing" &&
        meta?.source !== "draft"
      );
    });

  const handleMerge = async () => {
    if (!canMerge || !projectId) return;
    setIsMerging(true);
    try {
      await runFlattenShapes({ editor, shapes: imageShapes, projectId });
    } catch (error) {
      const message = error instanceof Error ? error.message : t("floatingToolbar.mergeFailed");
      toast.error(message);
    } finally {
      setIsMerging(false);
    }
  };

  const handleBatchDownload = async () => {
    if (shapes.length === 0) return;

    setIsDownloading(true);
    try {
      // Collect all files to download
      const files: FileToDownload[] = [];
      const usedNames = new Set<string>();

      for (let i = 0; i < shapes.length; i++) {
        const shape = shapes[i];
        const meta = (shape.meta as unknown as ImageMeta) || {};
        const isVid = shape.type === "video";

        let downloadUrl: string | null = null;
        if (meta?.source === "uploading" && meta.localPreviewUrl) {
          downloadUrl = meta.localPreviewUrl;
        } else if (isVid && meta?.videoUrl) {
          downloadUrl = meta.videoUrl;
        } else {
          const assetId = shape.props.assetId;
          if (assetId) {
            const asset = editor.getAsset(assetId);
            downloadUrl = asset?.props.src || null;
          }
        }

        if (!downloadUrl) continue;

        // Generate unique file name
        const ext = isVid ? ".mp4" : ".png";
        let baseName =
          meta?.originalFileName || meta?.name || `${isVid ? "video" : "image"}-${i + 1}`;
        // Remove extension if present, we'll add it back
        baseName = baseName.replace(/\.[^.]+$/, "");
        let fileName = `${baseName}${ext}`;

        // Ensure unique names
        let counter = 1;
        while (usedNames.has(fileName)) {
          fileName = `${baseName}-${counter}${ext}`;
          counter++;
        }
        usedNames.add(fileName);

        files.push({ url: downloadUrl, fileName });
      }

      if (files.length > 0) {
        const zipName = `berryon-${new Date().toISOString().slice(0, 10)}.zip`;
        await downloadFilesAsZip(files, zipName);
      }
    } finally {
      setIsDownloading(false);
    }
  };

  const canvasViewport = editor.getViewportScreenBounds();
  const viewport = safeViewport
    ? {
        x: safeViewport.x,
        y: safeViewport.y,
        w: safeViewport.w,
        maxX: safeViewport.x + safeViewport.w,
        maxY: safeViewport.y + safeViewport.h,
      }
    : canvasViewport;
  const maxWidth = Math.min(760, viewport.w - 16);
  return (
    <div
      role="toolbar"
      aria-label={t("floatingToolbar.selectedCount", { count: shapes.length })}
      className="pointer-events-auto fixed z-50 flex w-max max-w-full flex-wrap items-center gap-1 whitespace-nowrap rounded-[10px] border border-border/80 bg-popover/75 px-2 py-2 backdrop-blur-md"
      onWheel={(e) => {
        if (e.deltaX) e.preventDefault();
        e.stopPropagation();
      }}
      style={{
        overscrollBehavior: "contain",
        maxWidth,
        left: Math.max(
          viewport.x + maxWidth / 2 + 8,
          Math.min(position.x, viewport.maxX - maxWidth / 2 - 8),
        ),
        top: Math.max(viewport.y + 72, Math.min(position.y, viewport.maxY - 130)),
        transform: "translateX(-50%)",
      }}
    >
      {/* Selection count indicator */}
      <span className="px-2 text-[13px] text-muted-foreground">
        {t("floatingToolbar.selectedCount", { count: shapes.length })}
      </span>

      <SelectionLayerMenu />

      <button
        type="button"
        onClick={() => applyAutoLayoutToSelectedShapes(editor)}
        className={toolbarButtonClassName}
        title={t("imageTools.autoLayout")}
      >
        <SquaresFourIcon className="h-4 w-4" />
        <span>{t("imageTools.autoLayout")}</span>
      </button>

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={toolbarButtonClassName}
            aria-label={t("imageTools.alignDistribute")}
          >
            <AlignLeftIcon className="h-4 w-4" />
            <span>{t("imageTools.alignDistribute")}</span>
            <CaretDownIcon className="h-3 w-3" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" collisionPadding={8} className="z-[300] w-60">
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            {t("imageTools.align")}
          </DropdownMenuLabel>
          {ALIGN_OPTIONS.map(({ direction, labelKey, icon: OptionIcon }) => (
            <DropdownMenuItem
              key={direction}
              onSelect={() => applyAlignToSelectedShapes(editor, direction)}
            >
              <OptionIcon />
              {t(`imageTools.alignOptions.${labelKey}`)}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            {t("imageTools.distribute")}
          </DropdownMenuLabel>
          {DISTRIBUTE_OPTIONS.map(({ direction, icon: OptionIcon }) => (
            <DropdownMenuItem
              key={direction}
              disabled={shapes.length < 3}
              title={shapes.length < 3 ? t("imageTools.distributeNeedsThree") : undefined}
              onSelect={() => applyDistributeToSelectedShapes(editor, direction)}
            >
              <OptionIcon />
              {t(`imageTools.distributeOptions.${direction}`)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Merge (flatten) — only for 2+ image shapes, no videos / placeholders */}
      {canMerge && (
        <button
          type="button"
          onClick={handleMerge}
          aria-busy={isMerging}
          disabled={isMerging}
          className={`${toolbarButtonClassName} ${isMerging ? "cursor-wait opacity-60" : ""}`}
          title={t("floatingToolbar.merge")}
        >
          {isMerging ? <BerryOrbit /> : <StackIcon className="h-4 w-4" />}
          <PendingActionLabel
            pending={isMerging}
            label={t("floatingToolbar.merge")}
            pendingLabel={t("floatingToolbar.merging")}
          />
        </button>
      )}

      {imageShapes.length > 0 ? (
        <AddToMoodboardDropdown
          imageIds={moodboardImageIds}
          disabled={!canAddToMoodboard}
          buttonClassName={toolbarButtonClassName}
        />
      ) : null}

      {/* Batch download */}
      <button
        type="button"
        onClick={handleBatchDownload}
        aria-busy={isDownloading}
        disabled={isDownloading}
        className={`${toolbarButtonClassName} ${isDownloading ? "cursor-wait opacity-60" : ""}`}
        title={t("floatingToolbar.batchDownload")}
      >
        {isDownloading ? <BerryOrbit /> : <DownloadIcon className="h-4 w-4" />}
        <PendingActionLabel
          pending={isDownloading}
          label={t("floatingToolbar.batchDownload")}
          pendingLabel={t("floatingToolbar.downloading")}
        />
      </button>
    </div>
  );
}
