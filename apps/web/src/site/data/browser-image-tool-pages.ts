import { coreBrowserImageToolPages } from "./browser-image-tool-pages-core";
import { utilityBrowserImageToolPages } from "./browser-image-tool-pages-utility";
import type { BrowserImageToolPage } from "./browser-image-tools";

export const browserImageToolPages: readonly BrowserImageToolPage[] = [
  ...coreBrowserImageToolPages,
  ...utilityBrowserImageToolPages,
];
