import { getDefaultGptImage2Dimensions, type NodeFlowImageDraft } from "@repo/shared";

type ImageModel = NodeFlowImageDraft["model"];

/** Source catalogue order is independent of Berryon's provider registry. */
export const NODE_FLOW_IMAGE_CATALOG = [
  {
    id: "nano-banana-flash-lite",
    name: "nanoBananaLite",
    icon: "banana",
    resolution: "1K",
    tag: "new",
  },
  {
    id: "doubao-seedream-5.0-lite",
    name: "seedreamLite",
    icon: "seedream",
    resolution: "2K",
    model: "seedream-5-lite",
  },
  {
    id: "doubao-seedream-5.0-pro",
    name: "seedreamPro",
    icon: "seedream",
    resolution: "2K",
    tag: "new",
    model: "seedream-5-pro",
  },
  {
    id: "doubao-seedream-5.5",
    name: "seedream55",
    icon: "seedream",
    resolution: "2K",
    tag: "new",
    model: "seedream-5.5",
  },
  {
    id: "kling-image-4-0",
    name: "klingImage4",
    icon: "kling",
    resolution: "4K",
    tag: "new",
    model: "kling-v4-image",
  },
  { id: "doubao-seedream-4.0", name: "seedream4", icon: "seedream", resolution: "4K" },
  {
    id: "doubao-seedream-4.5",
    name: "seedream45",
    icon: "seedream",
    resolution: "2K",
    model: "seedream-4.5",
  },
  {
    id: "gpt-image-2.5-flare",
    name: "gptFlare",
    icon: "gpt",
    resolution: "4K",
    tag: "new",
    descriptor: "fast",
    model: "gpt-image-2.5-flare",
  },
  {
    id: "gpt-image-2.5-sunburst",
    name: "gptSunburst",
    icon: "gpt",
    resolution: "4K",
    tag: "new",
    descriptor: "fine",
    model: "gpt-image-2.5-sunburst",
  },
  {
    id: "gpt-image-2",
    name: "gpt2",
    icon: "gpt",
    resolution: "4K",
    tag: "popular",
    model: "gpt-image-2",
  },
  {
    id: "nano-banana-3",
    name: "nanoBanana3",
    icon: "banana",
    resolution: "8K",
    tag: "new",
    model: "nano-banana-3",
  },
  {
    id: "nano-banana-2.1",
    name: "nanoBanana21",
    icon: "banana",
    resolution: "4K",
    tag: "new",
    model: "nano-banana-2.1",
  },
  {
    id: "nano-banana-flash",
    name: "banana2",
    icon: "banana",
    resolution: "4K",
    model: "nano-banana-2",
  },
  {
    id: "tamar-google-gemini-pro",
    name: "bananaPro",
    icon: "banana",
    resolution: "4K",
    model: "nano-banana-pro",
    pending: true,
  },
  { id: "nano-banana", name: "banana", icon: "banana", resolution: "1080P" },
  {
    id: "midjourney-v7",
    name: "mj7",
    icon: "midjourney",
    resolution: "1080P",
    model: "midjourney-v7",
    pending: true,
  },
  {
    id: "midjourney-v8.2",
    name: "mj82",
    icon: "midjourney",
    resolution: "2K",
    tag: "new",
    model: "midjourney-v8.2",
    pending: true,
  },
  {
    id: "midjourney-v8.1",
    name: "mj81",
    icon: "midjourney",
    resolution: "2K",
    model: "midjourney-v8.1",
    pending: true,
  },
  { id: "midjourney-niji7", name: "mjNiji7", icon: "midjourney", resolution: "1080P" },
  { id: "flux-kontext-max", name: "fluxMax", icon: "flux", resolution: "1080P" },
  { id: "flux-kontext-pro", name: "flux", icon: "flux", resolution: "1080P" },
  { id: "fal-recraft-v4", name: "recraft", icon: "recraft", resolution: "1080P" },
  { id: "fal-recraft-v4-vector", name: "recraftVector", icon: "recraft", resolution: "1080P" },
  { id: "grok-2-image", name: "grok2", icon: "grok", resolution: "1080P" },
  {
    id: "hunyuan-image-3.5-preview",
    name: "hunyuan",
    icon: "hunyuan",
    resolution: "4K",
    tag: "new",
  },
  { id: "reve-2.1", name: "reve", icon: "reve", tag: "new" },
  { id: "grok-imagine-image", name: "grokImagine", icon: "grok", resolution: "2K", tag: "new" },
  {
    id: "grok-imagine-image-quality",
    name: "grokImagineQuality",
    icon: "grok",
    resolution: "2K",
    tag: "new",
  },
] as const satisfies readonly {
  id: string;
  name: string;
  icon: string;
  resolution?: string;
  tag?: "new" | "popular";
  descriptor?: "fast" | "fine";
  model?: ImageModel;
  pending?: boolean;
}[];

export const NODE_FLOW_DEFAULT_IMAGE_MODEL: ImageModel = "seedream-5-lite";

/** Measured source defaults, expressed through existing Berryon request fields. */
export function getNodeFlowImageModelDefaults(model: ImageModel): NodeFlowImageDraft | null {
  switch (model) {
    case "seedream-5-lite":
    case "seedream-5-pro":
    case "seedream-5.5":
      return { model, aspectRatio: "1:1", imageSize: "2K" };
    case "kling-v4-image":
      return { model, aspectRatio: "1:1", imageSize: "2K" };
    case "seedream-4.5":
      return { model, aspectRatio: "16:9", imageSize: "2K" };
    case "gpt-image-2":
    case "gpt-image-2.5-flare":
    case "gpt-image-2.5-sunburst":
      return {
        model,
        aspectRatio: "1:1",
        imageSize: "1K",
        quality: "low",
        ...getDefaultGptImage2Dimensions("1:1"),
      };
    case "nano-banana-3":
    case "nano-banana-2":
    case "nano-banana-2.1":
      return { model, aspectRatio: "auto", imageSize: "1K" };
    default:
      // No guessed Auto -> square conversion or MJ batch/variation conversion.
      return null;
  }
}
