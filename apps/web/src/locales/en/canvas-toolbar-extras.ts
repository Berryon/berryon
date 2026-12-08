/**
 * Extra floatingToolbar strings kept out of canvas.ts to respect the
 * 500-line-per-file guardrail. These are spread into floatingToolbar at
 * runtime so callers still use t("floatingToolbar.decompose") etc.
 */
export const toolbarExtras = {
  // Split Layers (decompose)
  decompose: "Split Layers",
  decomposePaidLabel: "Per-layer billing",
  decomposing: "Splitting...",
  decomposeUnavailableGenerating: "Please wait until generation completes",
  decomposeUnavailableUploading: "Please wait until upload completes",
  decomposeFailed: "Split layers failed, please retry",
  decomposeNoSubject: "No distinct subjects found in this image, please try a different one",
  decomposeBillingAria: "How Split Layers billing works",
  decomposeBillingTitle: "Charged by the number of layers created",
  decomposeBillingDescription:
    "Each layer costs {{perLayer}}. Starting a split reserves {{reserved}}, the price of {{maxLayers}} layers. After it finishes you are charged for the layers created and the rest is returned. A failed or cancelled split is refunded in full.",
  // Merge (flatten selected layers)
  merge: "Merge",
  merging: "Merging...",
  mergeFailed: "Merge failed, please retry",
} as const;
