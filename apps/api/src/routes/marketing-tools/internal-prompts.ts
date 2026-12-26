const AUTOMATIC_WATERMARK_PROMPT_SLUG = "automatic-watermark-cleanup";
const BALD_FILTER_PROMPT_SLUG = "bald-filter-portrait";
const BUZZ_CUT_FILTER_PROMPT_SLUG = "buzz-cut-filter-portrait";
const HAIR_COLOR_PROMPT_SLUG = "hair-color-portrait";
const PRODUCT_PHOTOGRAPHY_PROMPT_SLUG = "product-photography-studio";
const PHOTO_RESTORATION_PROMPT_SLUG = "photo-restoration-repair";

export const automaticWatermarkCleanupPrompt =
  "Use the uploaded image as the only source. First identify removable watermark overlays that the user owns or has permission to edit, including repeated diagonal internal anti-leak text, operator email or timestamp overlays, AI-generated corner labels, platform-generated AI badges, preview-only proof marks, client-proof stamps, draft labels, or other temporary review overlays. Remove only those removable overlays. Reconstruct the covered pixels naturally so the result matches the original scene, background, UI, chart, texture, lighting, product geometry, shadows, faces, and surrounding color. Preserve the original crop, composition, aspect ratio, subject identity, product packaging, legitimate brand marks, copyright notices, creator signatures, stock-photo marks, owned product labels, and all intentional text. If an area is ambiguous, preserve it rather than deleting it. Do not invent new content, new labels, or redesigned details.";

const baldFilterPrompt =
  "Remove all scalp hair and show a natural bald head. Keep the same recognizable adult, face, expression, pose, clothes, framing, lighting, and background; change only the hair on the scalp. Do not add text, logos, tattoos, jewelry, or glasses. Photorealistic, same camera angle, natural skin texture, no beautification.";

const buzzCutFilterPrompt =
  "Give this adult a very short 3 mm buzz cut with clippers all over, visible scalp through the even stubble, and a natural hairline. Keep the same recognizable adult, face, expression, pose, clothes, framing, lighting, and background; change only the hairstyle. Do not add text, logos, tattoos, jewelry, or glasses. Photorealistic, same camera angle, natural skin texture, no beautification.";

const hairColorPrompt =
  "Recolor only the hair to a cool ash brown. Keep the same recognizable adult, face, expression, skin tone, pose, clothes, framing, lighting, and background; keep the haircut, length, volume, and parting exactly as they are. Change only the hair pigment, adding strand-level highlights and shadow depth so the new color reads as real hair rather than a flat fill. Do not recolor the scalp, eyebrows, eyelashes, or skin; do not add text, logos, tattoos, jewelry, or glasses. Photorealistic, same camera angle, natural skin texture, no beautification.";

const productPhotographyPrompt =
  "Use the uploaded product photograph as the sole product reference. Place the exact same physical product in a clean, commercial e-commerce studio photograph: soft architectural daylight, warm neutral stone or matte light-grey cyclorama surface, realistic grounded contact shadow, subtle fill light, and crisp depth of field. Strictly preserve the product's exact silhouette, proportions, materials, cap or hardware geometry, colors, brand logo, and every printed word or number on the label without altering spelling or inventing extra copy. Remove household clutter, hands, harsh flash reflections, and messy backgrounds. Output one clean commercial product photograph with no added text, badges, props covering the label, or watermarks.";

const photoRestorationPrompt =
  "Use the uploaded old or damaged photograph as the only source. Cleanly restore physical wear—remove creases, fold lines, dust specks, white scratches, stains, faded yellow or magenta color cast, and motion softness—while strictly preserving the exact recognizable people, facial features, age, expression, hair, clothing, pose, background, and original crop. Keep natural photographic skin texture and period-authentic tones; do not smooth faces into plastic, do not beautify or invent new facial features, do not add extra people or objects, and do not add text, borders, or frames. Output one single restored photograph.";

const internalToolPrompts = {
  "ai-watermark-remover": {
    aspectRatio: "4:3",
    model: "gpt-image-2.6-flare",
    prompt: automaticWatermarkCleanupPrompt,
    promptSlug: AUTOMATIC_WATERMARK_PROMPT_SLUG,
  },
  "bald-filter": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: baldFilterPrompt,
    promptSlug: BALD_FILTER_PROMPT_SLUG,
  },
  "buzz-cut-filter": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: buzzCutFilterPrompt,
    promptSlug: BUZZ_CUT_FILTER_PROMPT_SLUG,
  },
  "ai-hair-color-changer": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: hairColorPrompt,
    promptSlug: HAIR_COLOR_PROMPT_SLUG,
  },
  "ai-product-photography": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: productPhotographyPrompt,
    promptSlug: PRODUCT_PHOTOGRAPHY_PROMPT_SLUG,
  },
  "photo-restoration": {
    aspectRatio: "auto",
    model: "gpt-image-2.6-flare",
    prompt: photoRestorationPrompt,
    promptSlug: PHOTO_RESTORATION_PROMPT_SLUG,
  },
} as const;

export function buildInternalMarketingToolPrompt({
  promptSlug,
  toolSlug,
}: {
  promptSlug?: string;
  toolSlug: string;
}) {
  const internalPrompt = internalToolPrompts[toolSlug as keyof typeof internalToolPrompts];
  if (!internalPrompt) return undefined;
  if (promptSlug && promptSlug !== internalPrompt.promptSlug) return null;
  return internalPrompt;
}
