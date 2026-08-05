export const agentEvents = {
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
  confirmation: {
    title: "Confirmation needed",
    confirm: "Confirm",
    cancel: "Cancel",
    credits: "{{credits}} credits",
    creditRange: "{{min}}-{{max}} credits",
  },
  error: {
    title: "Agent error",
    retry: "Retry",
  },
  suggestion: "Suggestion",
};
