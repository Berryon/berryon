import { type FileToDownload, downloadFilesAsZip } from "@/lib/download-utils";
import type { ImageMeta } from "@/lib/image-assets";
import { DownloadIcon, SpinnerGapIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Editor, TLImageShape, TLVideoShape } from "tldraw";

type MediaShape = TLImageShape | TLVideoShape;

interface MultiSelectToolbarProps {
  editor: Editor;
  shapes: MediaShape[];
  position: { x: number; y: number };
}

export function MultiSelectToolbar({ editor, shapes, position }: MultiSelectToolbarProps) {
  const { t } = useTranslation("canvas");
  const [isDownloading, setIsDownloading] = useState(false);

  const toolbarButtonClassName =
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-transparent px-3.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground";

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

  return (
    <div
      className="pointer-events-auto fixed z-50 flex items-center gap-1 whitespace-nowrap rounded-full border border-border/80 bg-popover/75 px-2 py-2 backdrop-blur-md"
      style={{
        left: position.x,
        top: position.y,
        transform: "translateX(-50%)",
      }}
    >
      {/* Selection count indicator */}
      <span className="px-2 text-[13px] text-muted-foreground">
        {t("floatingToolbar.selectedCount", { count: shapes.length })}
      </span>

      {/* Batch download */}
      <button
        type="button"
        onClick={handleBatchDownload}
        disabled={isDownloading}
        className={`${toolbarButtonClassName} ${isDownloading ? "cursor-wait opacity-60" : ""}`}
        title={t("floatingToolbar.batchDownload")}
      >
        {isDownloading ? (
          <SpinnerGapIcon className="h-4 w-4 animate-spin" />
        ) : (
          <DownloadIcon className="h-4 w-4" />
        )}
        <span>
          {isDownloading ? t("floatingToolbar.downloading") : t("floatingToolbar.batchDownload")}
        </span>
      </button>
    </div>
  );
}
