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
