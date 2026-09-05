import { type MarketingPrompt, getPromptBySlug } from "../../data";

export function mergeMarketingPrompts(
  basePrompts: MarketingPrompt[],
  extraPrompts: MarketingPrompt[],
) {
  const merged = new Map<string, MarketingPrompt>();
  for (const prompt of basePrompts) merged.set(prompt.slug, prompt);
  for (const prompt of extraPrompts) merged.set(prompt.slug, prompt);
  return [...merged.values()];
}

export async function fetchMarketingPromptDetail(slug: string) {
  return getPromptBySlug(slug) ?? null;
}
