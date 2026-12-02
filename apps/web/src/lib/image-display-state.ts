import type { GenerationBindingStatus } from "./generation-binding";
import type { ImageMeta } from "./image-assets";

export function imageDisplayState(
  source: ImageMeta["source"] | undefined,
  task: GenerationBindingStatus | undefined,
  bytes: "loading" | "ready" | "error",
) {
  if (task === "pending") return "generating";
  if (task === "failed" || task === "cancelled") return task;
  if (!task) {
    if (source === "draft") return "draft";
    if (source === "generating" || source === "decomposing") return "generating";
  }
  return bytes;
}

export function usesNativeImageRenderer(
  name: string,
  source: ImageMeta["source"] | undefined,
  task: GenerationBindingStatus | undefined,
) {
  if (name || source === "draft" || source === "generating" || source === "decomposing")
    return false;
  return !task || task === "succeeded" || task === "applied";
}
