/**
 * Extra floatingToolbar strings kept out of canvas.ts to respect the
 * 500-line-per-file guardrail. These are spread into floatingToolbar at
 * runtime so callers still use t("floatingToolbar.decompose") etc.
 */
export const toolbarExtras = {
  // Split Layers (decompose)
  decompose: "Split Layers",
  decomposeFreeLabel: "First free",
  decomposePaidLabel: "Per-layer billing",
  decomposing: "Splitting...",
  decomposeUnavailableGenerating: "Please wait until generation completes",
  decomposeUnavailableUploading: "Please wait until upload completes",
  decomposeFailed: "Split layers failed, please retry",
  decomposeNoSubject: "No distinct subjects found in this image, please try a different one",
  decomposeBillingAria: "How Split Layers billing works",
  decomposeBillingFreeTitle: "This successful split is free",
  decomposeBillingFreeDescription:
    "No credits are reserved when you start. The first-free benefit is used only after layers are successfully created; a failed or cancelled attempt remains free to retry.",
  decomposeBillingLaterTitle: "How later splits are charged",
  decomposeBillingTitle: "Charged by the number of layers created",
  decomposeBillingDescription:
    "{{count}} credits are temporarily reserved when a split starts. After completion, the charge is calculated from the number of layers created: any amount below {{count}} is returned automatically, Berryon covers any amount above {{count}}, and the full reservation is returned if the split fails or is cancelled.",
  // Merge (flatten selected layers)
  merge: "Merge",
  merging: "Merging...",
  mergeFailed: "Merge failed, please retry",
} as const;
