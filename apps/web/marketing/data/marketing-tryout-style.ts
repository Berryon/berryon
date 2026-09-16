import type { MarketingLocale } from "../lib/i18n";

export type MarketingTryoutStyleCopy = Record<
  MarketingLocale,
  readonly [title: string, preview: string]
>;

export type MarketingTryoutStyle = {
  id: string;
  previewSrc: string;
  copy: MarketingTryoutStyleCopy;
  guidance: string;
};

export type AppliedMarketingTryoutStyle = {
  prompt: string;
  promptSlug: string;
  styleId: string;
};

export type MarketingStylePickerItem = {
  id: string;
  previewSrc: string;
  title: string;
  preview: string;
};

export function getMarketingTryoutStyle(
  styles: readonly MarketingTryoutStyle[],
  id: string | null | undefined,
) {
  return styles.find((style) => style.id === id) ?? styles[0];
}

export function localizeMarketingTryoutStyle(
  style: MarketingTryoutStyle,
  locale: MarketingLocale,
): MarketingStylePickerItem {
  const [title, preview] = style.copy[locale];
  return {
    id: style.id,
    preview,
    previewSrc: style.previewSrc,
    title,
  };
}

/**
 * Apply a selected tryout style at generate time: keep the user's subject
 * prompt, then append English "Style direction" guidance. promptSlug is
 * metadata only (`${prefix}-${style.id}`); the tryout API has no style-id field.
 */
export function applyMarketingTryoutStyle(
  userPrompt: string,
  style: MarketingTryoutStyle | undefined,
  promptSlugPrefix: string,
): AppliedMarketingTryoutStyle {
  const trimmed = userPrompt.trim();
  if (!style) {
    return { prompt: trimmed, promptSlug: "", styleId: "" };
  }
  const prompt = trimmed.includes(style.guidance)
    ? trimmed
    : `${trimmed}\n\nStyle direction:\n${style.guidance}`;
  return {
    prompt,
    promptSlug: `${promptSlugPrefix}-${style.id}`,
    styleId: style.id,
  };
}
