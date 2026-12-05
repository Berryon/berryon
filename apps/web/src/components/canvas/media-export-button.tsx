import { DownloadIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLShapeId, useEditor, useMenuIsOpen } from "tldraw";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { exportCanvasImage } from "@/lib/canvas-artwork-export";
import {
  downloadFileWithFallback,
  IMAGE_EXPORT_FORMATS,
  type ImageExportFormat,
} from "@/lib/download-utils";

interface MediaExportSource {
  shapeId: TLShapeId;
  url: string;
  fileName: string;
}

interface MediaExportButtonProps {
  isVideo: boolean;
  compact: boolean;
  buttonClassName: string;
  getSource: () => MediaExportSource | null;
}

const exportFormatLabelKeys: Record<ImageExportFormat, string> = {
  jpg: "floatingToolbar.exportJpg",
  png: "floatingToolbar.exportPng",
  webp: "floatingToolbar.exportWebp",
};

export function MediaExportButton({
  isVideo,
  compact,
  buttonClassName,
  getSource,
}: MediaExportButtonProps) {
  const { t } = useTranslation("canvas");
  const editor = useEditor();
  const [menuOpen, onMenuOpenChange] = useMenuIsOpen("berryon-media-export");

  const handleVideoExport = async () => {
    const source = getSource();
    if (!source) return;
    await downloadFileWithFallback(source.url, source.fileName);
  };

  const handleImageExport = async (format: ImageExportFormat) => {
    const source = getSource();
    if (!source) return;

    if (!(await exportCanvasImage(editor, source.shapeId, source.url, source.fileName, format))) {
      toast.error(t("floatingToolbar.exportFailed"));
    }
  };

  const label = t("floatingToolbar.export");
  const button = (
    <button
      type="button"
      onClick={isVideo ? () => void handleVideoExport() : undefined}
      className={buttonClassName}
      aria-label={isVideo ? t("floatingToolbar.exportVideo") : t("floatingToolbar.exportImage")}
    >
      <DownloadIcon className="h-4 w-4" />
      {!compact && <span>{label}</span>}
    </button>
  );
  if (isVideo) {
    return compact ? (
      <Tooltip>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent side="top">{label}</TooltipContent>
      </Tooltip>
    ) : (
      button
    );
  }

  const dropdownTrigger = <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>;
  return (
    <DropdownMenu modal={false} open={menuOpen} onOpenChange={onMenuOpenChange}>
      {compact ? (
        <Tooltip>
          <TooltipTrigger asChild>{dropdownTrigger}</TooltipTrigger>
          <TooltipContent side="top">{label}</TooltipContent>
        </Tooltip>
      ) : (
        dropdownTrigger
      )}
      <DropdownMenuContent
        align="end"
        side="bottom"
        collisionPadding={8}
        className="z-[300] w-40 min-w-0"
      >
        {IMAGE_EXPORT_FORMATS.map((format) => (
          <DropdownMenuItem key={format} onSelect={() => void handleImageExport(format)}>
            {t(exportFormatLabelKeys[format])}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
