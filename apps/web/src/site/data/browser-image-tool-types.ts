export type BrowserImageToolProof = {
  id: string;
  src: string;
  width: number;
  height: number;
  alt: string;
  title: string;
  sourceLabel: string;
  outputLabel: string;
  caption: string;
};

export type BrowserImageToolUi = {
  crop?: {
    ratio: string;
    defaultPosition: string;
    imagePosition: string;
    useBatchPosition: string;
    previewTitle: string;
    previewNote: string;
    previewAlt: (fileName: string) => string;
    dimensions: (width: number, height: number) => string;
    positions: Record<"center" | "top" | "bottom" | "left" | "right", string>;
  };
  dropTitle: string;
  settings: string;
  outputFormat: string;
  quality: (percent: number) => string;
  reset: string;
  processing: string;
  outputTitle: string;
  downloadable: (count: number) => string;
  downloadAll: string;
  editInCanvas: string;
  noOutputTitle: string;
  noOutputBody: string;
  invalidFile: string;
  readFailed: string;
  proofEyebrow: string;
  proofTitle: string;
  proofNote: string;
  examplesEyebrow: string;
  faqSummary: string;
  relatedEyebrow: string;
  relatedTitle: string;
  viewAll: string;
};
export const BROWSER_IMAGE_TOOL_IDS = [
  "batch-image-cropper",
  "image-converter",
  "webp-to-png",
  "webp-to-jpg",
  "png-to-webp",
  "jpg-to-png",
  "image-resizer",
  "image-compressor",
  "remove-exif-metadata",
  "favicon-generator",
  "rotate-image",
  "image-color-picker",
  "split-image",
  "sprite-sheet-maker",
] as const;
