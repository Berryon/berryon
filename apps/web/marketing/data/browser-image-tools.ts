import type { BrowserImageToolProof, BrowserImageToolUi } from "./browser-image-tool-types";

export type { BrowserImageToolProof, BrowserImageToolUi } from "./browser-image-tool-types";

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

export type BrowserImageToolId = (typeof BROWSER_IMAGE_TOOL_IDS)[number];

export type BrowserImageToolKind =
  | "compress"
  | "convert"
  | "crop"
  | "favicon"
  | "metadata"
  | "palette"
  | "resize"
  | "split"
  | "sprite"
  | "transform";

export type BrowserImageFormat = "image/jpeg" | "image/png" | "image/webp";

export type BrowserImageToolPage = {
  id: BrowserImageToolId;
  route: string;
  aliases?: string[];
  kind: BrowserImageToolKind;
  title: string;
  shortTitle: string;
  eyebrow: string;
  description: string;
  seo: {
    title: string;
    description: string;
  };
  inputHint: string;
  primaryAction: string;
  fixedOutputFormat?: BrowserImageFormat;
  preferredOutputFormat: BrowserImageFormat;
  examples: Array<{ title: string; body: string }>;
  faqs: Array<{ question: string; answer: string }>;
  proofs?: readonly BrowserImageToolProof[];
  ui?: BrowserImageToolUi;
  related: BrowserImageToolId[];
};

export const BROWSER_IMAGE_FORMAT_LABELS: Record<BrowserImageFormat, string> = {
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "image/webp": "WebP",
};

import { browserImageToolPages } from "./browser-image-tool-pages";

export { browserImageToolPages };

export function getBrowserImageToolPage(id: BrowserImageToolId) {
  return browserImageToolPages.find((page) => page.id === id);
}

export function getBrowserImageToolPageByRoute(route: string) {
  const normalizedRoute = route.replace(/\/+$/, "") || "/";
  return browserImageToolPages.find(
    (page) => page.route === normalizedRoute || page.aliases?.includes(normalizedRoute),
  );
}
