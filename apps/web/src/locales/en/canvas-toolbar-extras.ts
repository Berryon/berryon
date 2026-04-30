/**
 * Extra floatingToolbar strings kept out of canvas.ts to respect the
 * 500-line-per-file guardrail. These are spread into floatingToolbar at
 * runtime so callers still use t("floatingToolbar.decompose") etc.
 */
export const toolbarExtras = {
  // Split Layers (decompose)
  decompose: "Split Layers",
  decomposing: "Splitting...",
  decomposeUnavailableGenerating: "Please wait until generation completes",
  decomposeUnavailableUploading: "Please wait until upload completes",
  decomposeFailed: "Split layers failed, please retry",
  decomposeNoSubject: "No distinct subjects found in this image, please try a different one",
  // Merge (flatten selected layers)
  merge: "Merge",
  merging: "Merging...",
  mergeFailed: "Merge failed, please retry",
} as const;
