import {
  IMAGE_EXPORT_FORMATS,
  type ImageExportFormat,
  downloadFileWithFallback,
  exportImageAsFormatWithFallback,
} from "@/lib/download-utils";
import { DownloadIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type DropdownOption, ToolbarDropdownButton } from "./toolbar-dropdown-button";

interface MediaExportSource {
  url: string;
  fileName: string;
}

interface MediaExportButtonProps {
  isVideo: boolean;
  buttonClassName: string;
  getSource: () => MediaExportSource | null;
}

const exportFormatLabelKeys: Record<ImageExportFormat, string> = {
  jpg: "floatingToolbar.exportJpg",
  png: "floatingToolbar.exportPng",
  webp: "floatingToolbar.exportWebp",
};

export function MediaExportButton({ isVideo, buttonClassName, getSource }: MediaExportButtonProps) {
  const { t } = useTranslation("canvas");

  const exportOptions: DropdownOption<ImageExportFormat>[] = IMAGE_EXPORT_FORMATS.map((format) => ({
    value: format,
    label: t(exportFormatLabelKeys[format]),
  }));

  const handleVideoExport = async () => {
    const source = getSource();
    if (!source) return;
    await downloadFileWithFallback(source.url, source.fileName);
  };

  const handleImageExport = async (format: ImageExportFormat) => {
    const source = getSource();
    if (!source) return;

    const result = await exportImageAsFormatWithFallback(source.url, source.fileName, format);
    if (!result.success) {
      toast.error(t("floatingToolbar.exportFailed"));
    }
  };

  if (isVideo) {
    return (
      <button
        type="button"
        onClick={handleVideoExport}
        className={buttonClassName}
        title={t("floatingToolbar.exportVideo")}
      >
        <DownloadIcon className="h-4 w-4" />
        <span>{t("floatingToolbar.export")}</span>
      </button>
    );
  }

  return (
    <ToolbarDropdownButton<ImageExportFormat>
      icon={<DownloadIcon className="h-4 w-4" />}
      label={t("floatingToolbar.export")}
      options={exportOptions}
      onSelect={(format) => void handleImageExport(format)}
      title={t("floatingToolbar.exportImage")}
      buttonClassName={buttonClassName}
      menuClassName="w-44"
    />
  );
}
