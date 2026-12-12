/**
 * Extra floatingToolbar strings kept out of canvas.ts to respect the
 * 500-line-per-file guardrail. These are spread into floatingToolbar at
 * runtime so callers still use t("floatingToolbar.decompose") etc.
 */
export const toolbarExtras = {
  // Split Layers (decompose)
  decompose: "Split Layers",
  decomposePerLayerUnit: "/layer",
  decomposePaidLabel: "Per-layer billing",
  decomposing: "Splitting...",
  decomposeUnavailableGenerating: "Please wait until generation completes",
  decomposeUnavailableUploading: "Please wait until upload completes",
  decomposeFailed: "Split layers failed, please retry",
  decomposeNoSubject: "No distinct subjects found in this image, please try a different one",
  decomposeBillingAria: "How Split Layers billing works",
  decomposeBillingTitle: "Charged by the number of layers created",
  decomposeBillingDescription:
    "Billed per layer created ({{perLayer}}/layer, max {{maxLayers}}). Unused reserve is refunded automatically.",
  // Merge (flatten selected layers)
  merge: "Merge",
  merging: "Merging...",
  mergeFailed: "Merge failed, please retry",
  // Vectorize (Recraft)
  vectorize: "Vectorize",
  vectorizeFailed: "Vectorize failed, please retry",
  vectorizeUnavailableGenerating: "Please wait until generation completes",
  vectorizeUnavailableUploading: "Please wait until upload completes",
} as const;
