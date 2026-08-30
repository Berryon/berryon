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
    "Generate an AI image and place it on the canvas. Call this tool immediately when the user asks to create, draw, or generate an image and the exact deliverable is resolved. Ask a clarifying question first when critical details are missing.",
    "",
    'The prompt must name one exact deliverable and intended use. A reference such as "this", "that", "it", or "the direction" does not select one candidate when earlier discussion still contains two or more materially different deliverables. Never choose by list order or personal preference; ask which deliverable before calling this paid tool.',
    "",
    "When the user attached reference images, they are automatically passed to the model as input images in the same order as they appear in the user message (the first attached image is input image 1, the second is input image 2, and so on). Refer to each input positionally and state its role. Structure the prompt as exact deliverable and transformation, key details, requested changes, critical invariants, then composition and style. Never use @-label syntax. Do not restate every visible detail, but repeat critical invariants on revisions to prevent drift.",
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
    'When the user attached reference images, they are automatically passed to the model as input images in the same order as they appear in the user message (the first attached image is input image 1, and so on). The prompt must describe only the requested motion or change, refer to references positionally (e.g. "the first reference image"), never use @-label syntax, and must NOT re-describe content that already exists in a reference image.',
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
