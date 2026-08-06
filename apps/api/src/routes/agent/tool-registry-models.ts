import { IMAGE_MODEL_LIST, VIDEO_MODEL_LIST } from "@repo/shared";

function collectImageAspectRatios(): string[] {
  const set = new Set<string>();
  for (const model of IMAGE_MODEL_LIST) {
    for (const ratio of model.supportedAspectRatios) {
      if (ratio !== "auto") set.add(ratio);
    }
  }
  return [...set];
}

function collectVideoAspectRatios(): string[] {
  const set = new Set<string>();
  for (const model of VIDEO_MODEL_LIST) {
    for (const ratio of model.supportedAspectRatios) {
      set.add(ratio);
    }
  }
  return [...set];
}

export function buildImageDescription(): string {
  const lines = [
    "Generate an AI image and place it on the canvas. Call this tool immediately when the user asks to create, draw, or generate an image — an explicit generation request is a direct command, never defer it or promise it without calling this tool. Ask a clarifying question first only when critical details (subject, style, or format) are genuinely missing.",
    "",
    "Available image models:",
  ];

  for (const model of IMAGE_MODEL_LIST) {
    const ratios = model.supportedAspectRatios.filter((r) => r !== "auto").join(", ");
    lines.push(`- ${model.id}: ${model.name}. Supports ${ratios}`);
  }

  lines.push(
    "",
    "When Model Preferences provides an allowed image model list, modelId must come from that list. Otherwise omit modelId.",
  );
  return lines.join("\n");
}

export function buildVideoDescription(): string {
  const lines = [
    "Generate an AI video and place it on the canvas. Call this tool immediately when the user asks to create a video or animation — an explicit generation request is a direct command, never defer it or promise it without calling this tool. Ask a clarifying question first only when critical details are genuinely missing.",
    "",
    "Available video models:",
  ];

  for (const model of VIDEO_MODEL_LIST) {
    const durations = model.supportedDurations.join(", ");
    const ratios = model.supportedAspectRatios.join(", ");
    lines.push(`- ${model.id}: ${model.name}. Durations: ${durations}s. Aspect ratios: ${ratios}`);
  }

  lines.push(
    "",
    "When Model Preferences provides an allowed video model list, modelId must come from that list. Otherwise omit modelId.",
  );
  return lines.join("\n");
}

export const imageAspectRatios = collectImageAspectRatios();
export const videoAspectRatios = collectVideoAspectRatios();
