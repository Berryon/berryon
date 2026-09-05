import type { BrowserImageFormat, BrowserImageToolPage } from "../../data/browser-image-tools";
import {
  type BrowserImageInput,
  type BrowserImageOutput,
  type CropOptions,
  type SplitOptions,
  type TransformOptions,
  compressImage,
  convertImage,
  createFaviconSet,
  cropImage,
  extractPalette,
  resizeImage,
  splitImage,
  transformImage,
} from "../../lib/browser-image-tools";

export type BrowserImageToolRunSettings = {
  aspectRatio: string;
  cropPosition: CropOptions["position"];
  flipHorizontal: boolean;
  flipVertical: boolean;
  keepAspectRatio: boolean;
  outputFormat: BrowserImageFormat;
  page: BrowserImageToolPage;
  quality: number;
  resizeHeight: string;
  resizeScale: string;
  resizeWidth: string;
  rotation: TransformOptions["rotation"];
  splitColumns: string;
  splitHeight: string;
  splitMode: SplitOptions["mode"];
  splitRows: string;
};

export async function runBrowserImageToolForInput(
  input: BrowserImageInput,
  settings: BrowserImageToolRunSettings,
): Promise<BrowserImageOutput[]> {
  const outputFormat = settings.page.fixedOutputFormat ?? settings.outputFormat;

  switch (settings.page.kind) {
    case "compress":
      return [await compressImage(input, outputFormat, settings.quality)];
    case "convert":
    case "metadata":
      return [await convertImage(input, outputFormat, settings.quality)];
    case "crop":
      return [
        await cropImage(
          input,
          {
            aspectRatio:
              settings.aspectRatio === "original" ? null : Number(settings.aspectRatio) || 1,
            position: settings.cropPosition,
          },
          outputFormat,
          settings.quality,
        ),
      ];
    case "favicon":
      return createFaviconSet(input);
    case "palette":
      return [await extractPalette(input)];
    case "resize":
      return [
        await resizeImage(
          input,
          {
            height: numericOrNull(settings.resizeHeight),
            keepAspectRatio: settings.keepAspectRatio,
            scale: Number(settings.resizeScale) || 100,
            width: numericOrNull(settings.resizeWidth),
          },
          outputFormat,
          settings.quality,
        ),
      ];
    case "split":
      return splitImage(
        input,
        {
          columns: Number(settings.splitColumns) || 1,
          mode: settings.splitMode,
          rows: Number(settings.splitRows) || 2,
          targetHeight: Number(settings.splitHeight) || 1350,
        },
        outputFormat,
        settings.quality,
      );
    case "sprite":
      throw new Error("SPRITE_BATCH_WORKBENCH_REQUIRED");
    case "transform":
      return [
        await transformImage(
          input,
          {
            flipHorizontal: settings.flipHorizontal,
            flipVertical: settings.flipVertical,
            rotation: settings.rotation,
          },
          outputFormat,
          settings.quality,
        ),
      ];
  }
}

function numericOrNull(value: string) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) && numericValue > 0 ? numericValue : null;
}
