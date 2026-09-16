// Versions share an introduction page when they belong to the same model family.
export const modelPageRoutes: Record<string, string> = {
  "gpt-image-2.5-flare": "/gpt-image-2-5",
  "gpt-image-2.5-sunburst": "/gpt-image-2-5",
  "gpt-image-2": "/gpt-image-2",
  "gpt-image-1.5": "/gpt-image-1-5",
  "nano-banana-2": "/nano-banana-2",
  "nano-banana-pro": "/nano-banana-pro",
  "seedream-4.5": "/seedream-4-5",
  "seedream-5-lite": "/seedream-5-lite",
  "seedream-5-pro": "/seedream-5-pro",
  "flux-2-pro": "/flux-2",
  "midjourney-v8.2": "/midjourney",
  "midjourney-v8.1": "/midjourney",
  "midjourney-v7": "/midjourney",
  "veo-3.1-fast-generate-preview": "/veo-3-1",
  "veo-3.1-generate-preview": "/veo-3-1",
  "kling-v3-pro": "/kling-3-0",
  "seedance-v1.5-pro": "/seedance-1-5-pro",
  "seedance-2.5": "/seedance-2-5",
  "seedance-2.0": "/seedance-2-0",
  "seedance-2.0-fast": "/seedance-2-0",
  "happy-horse": "/happy-horse",
};

export const modelFamilyNames: Record<string, string> = {
  "/gpt-image-2-5": "GPT Image 2.5",
  "/midjourney": "Midjourney",
  "/veo-3-1": "Veo 3.1",
  "/seedance-2-0": "Seedance 2.0",
};

export const newModelPageSlugs = [
  "gpt-image-1-5",
  "nano-banana-pro",
  "seedream-4-5",
  "seedream-5-lite",
  "seedream-5-pro",
  "flux-2",
  "midjourney",
  "veo-3-1",
  "kling-3-0",
  "seedance-1-5-pro",
  "happy-horse",
] as const;
