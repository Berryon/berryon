import { modelPageRoutes } from "../../data/model-routes";

export function getMarketingModelName(modelId: string) {
  const displayNames: Record<string, string> = {
    "gpt-image-2.6-flare": "GPT Image 2.6 Flare",
    "gpt-image-2.6-sunburst": "GPT Image 2.6 Sunburst",
    "gpt-image-2.5-flare": "GPT Image 2.5 Flare",
    "gpt-image-2.5-sunburst": "GPT Image 2.5 Sunburst",
    "gpt-image-2": "GPT Image 2",
    "muse-image-2": "Meta Muse Image 2",
    "flux-3.1-image": "FLUX 3.1 Image",
    "flux-3.1-image-fast": "FLUX 3.1 Image Fast",
    "nano-banana-3": "Nano Banana 3",
    "nano-banana-2.1": "Nano Banana 2.1",
    "nano-banana-2": "Nano Banana 2",
    "seedream-5-lite": "Seedream 5.0 Lite",
    "seedream-5-pro": "Seedream 5.0 Pro",
    "seedream-5.5": "Seedream 5.5",
    "seedance-2.6": "Seedance 2.6",
    "pixverse-v7": "PixVerse V7",
    "seedance-2.6-flash": "Seedance 2.6 Flash",
    "seedance-2.5": "Seedance 2.5",
    "seedance-2.0": "Seedance 2.0",
    "kling-v4.5-preview": "Kling 4.5 Preview",
    "muse-video-2": "Meta Muse Video 2",
    "muse-video-2-fast": "Muse Video 2 Fast",
    happywan: "HappyWan",
    "happywan-prime": "HappyWan Prime",
  };

  return displayNames[modelId] ?? modelId;
}

export function getMarketingModelRoute(modelId: string | null | undefined) {
  if (!modelId) return null;

  return modelPageRoutes[modelId] ?? null;
}
