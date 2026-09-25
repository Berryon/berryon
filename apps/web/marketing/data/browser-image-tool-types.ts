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
