export const taskDetail = {
  section: {
    error: "Error",
    prompt: "Prompt",
    params: "Parameters",
    credits: "Compute",
  },
  param: {
    model: "Model",
    quality: "Quality",
    size: "Size",
    aspectRatio: "Aspect ratio",
    refImages: "References",
    refImagesCount: "{{count}} images",
  },
  credits: {
    reserved: "Reserved",
    status: "Status",
    state: {
      pending: "Pending",
      reserved: "Held",
      consumed: "Charged",
      refunded: "Refunded",
      failed: "Error",
    },
  },
  action: {
    copyPrompt: "Copy prompt",
    copyError: "Copy error",
    retry: "Regenerate",
    close: "Close",
  },
  copied: "Copied",
  promptEmpty: "No prompt",
  errorEmpty: "No error details available",
  labels: {
    upscale: "Upscale {{factor}}",
    bgRemove: "Remove background",
    untitled: "Untitled task",
  },
  a11yTitle: "Task details",
  a11yDescription: "View prompt, parameters, and compute cost for this generation task.",
} as const;
