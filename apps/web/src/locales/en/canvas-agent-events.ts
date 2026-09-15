export const agentEvents = {
  labTrace: {
    readPrompt:
      "Look at the canvas and describe the sections of this proposal. Do not change anything yet.",
    readAnswer:
      "The proposal contains a product definition, hero visual, and packaging image. They share a restrained silver, black, and ivory palette. The canvas is unchanged.",
    editPrompt:
      "Change Summer Limited to Early Autumn Limited in the title. Keep the body and everything else unchanged.",
    editAnswer:
      "Changed Summer Limited to Early Autumn Limited in the text card; everything else is unchanged.",
    generatePrompt:
      "Generate a square product render in this direction. Keep the camera recognizable, the materials and construction believable, and the background clean.",
    taskPrompt:
      "Square vintage camera desktop product render; recognizable silhouette, believable materials and construction, clean background.",
    taskName: "Vintage camera product render",
    readSummary: "Inspect canvas and summarize observations",
    readSource: "Adapted from anonymized DeepSeek regression logs dated 2026-09-02",
    readTitle: "Inspect canvas",
    readDescription: "Read 4 canvas elements and their visible content",
    observeTitle: "Summarize observations",
    observeDescription: "Identify the product definition, hero visual, and packaging image",
    editSummary: "Read target copy and make a focused edit",
    readCopyTitle: "Read text card",
    readCopyDescription: "Locate Summer Limited and read the complete body",
    editTitle: "Edit text",
    editDescription: "Replace only the requested title; preserve the body and other canvas content",
    generateSummary: "Generate square product render",
    generateSource: "Adapted from anonymized DeepSeek generation logs dated 2026-08-27",
    submitTitle: "Submit generation task",
    submitDescription:
      "Extracted square ratio, product silhouette, material, and background constraints",
    generateTitle: "Generate image",
    generateDescription: "The generation service is processing; results will appear automatically",
  },
  process: {
    history: "Execution · {{count}} steps",
    responding: "Processing request",
    failed: "Execution needs attention",
    submitted: "Task submitted",
    unconfirmed: "Completion not confirmed",
    cancelled: "Conversation turn stopped",
    interrupted: "Connection interrupted; result unconfirmed",
    limitReached: "This turn reached its processing limit",
    blocked: "A plan upgrade is required to continue",
    subscriptionTitle: "Upgrade your plan to use this model",
    upgrade: "Upgrade plan",
  },
  role: {
    user: "You",
    assistant: "Assistant",
    system: "System",
  },
  toolCall: "Calling {{tool}}",
  toolStatus: {
    pending: "Running {{tool}}",
    dispatched: "Sent {{tool}} to the canvas",
    success: "Completed {{tool}}",
    error: "{{tool}} failed",
    retry: "Retrying {{tool}}",
  },
  groupCount: "{{label}} × {{count}}",
  media: {
    imageTitle: "Generated image",
    videoTitle: "Generated video",
    imageAlt: "Generated image from agent",
    videoLabel: "Generated video preview",
    addToCanvas: "Add to canvas",
  },
  canvas: {
    title: "Canvas updated",
    grouped: "{{action}} {{count}} shapes · {{runs}} updates",
    fallback: "{{action}} {{count}} shape",
    fallback_other: "{{action}} {{count}} shapes",
    actions: {
      create: "Created",
      update: "Updated",
      delete: "Deleted",
      move: "Moved",
      select: "Selected",
      arrange: "Arranged",
    },
  },
  error: {
    title: "Agent error",
    retry: "Retry",
  },
  suggestion: "Suggestion",
};
