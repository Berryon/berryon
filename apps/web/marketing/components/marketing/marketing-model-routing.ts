export function getMarketingModelName(modelId: string) {
  const displayNames: Record<string, string> = {
    "gpt-image-2.5-flare": "GPT Image 2.5 Flare",
    "gpt-image-2.5-sunburst": "GPT Image 2.5 Sunburst",
    "gpt-image-2": "GPT Image 2",
    "nano-banana-2": "Nano Banana 2",
    "seedance-2.0": "Seedance 2.0",
  };

  return displayNames[modelId] ?? modelId;
}

export function getMarketingModelRoute(modelId: string | null | undefined) {
  if (!modelId) return null;

  const routes: Record<string, string> = {
    "gpt-image-2.5-flare": "/gpt-image-2-5",
    "gpt-image-2.5-sunburst": "/gpt-image-2-5",
    "gpt-image-2": "/gpt-image-2",
    "nano-banana-2": "/nano-banana-2",
    "seedance-2.0": "/seedance-2-0",
  };

  return routes[modelId] ?? null;
}
