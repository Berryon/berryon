export const delivery = {
  progress: "{{ready}} of {{total}} ready",
  slotFailed: "{{name}} failed",
  downloadAll: "Download all",
  retryZip: "Retry ZIP",
  downloadSlot: "Download {{name}}",
  redoSlot: "Redo {{name}}",
  price_one: "{{count}} credit",
  price_other: "{{count}} credits",
  confirmPrice_one:
    "Generate this slot again for {{count}} credit. Your current files stay available.",
  confirmPrice_other:
    "Generate this slot again for {{count}} credits. Your current files stay available.",
  confirm: "Confirm redo",
  restore: "Restore to canvas",
  retryCanvas: "Canvas update failed. Retry",
  states: {
    paused: "Paused",
    pending: "Waiting",
    running: "Generating",
    ready: "Ready",
    failed: "Failed",
    blocked: "Blocked",
  },
  errors: {
    zip: "Couldn’t download the complete ZIP. Try again.",
    file: "File download failed. Try again.",
    redo: "Redo request failed. Check the current price and try again.",
  },
};
