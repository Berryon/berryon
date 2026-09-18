import { archivePrompts } from "./archive-prompts.generated";
import { type PromptCategory, promptSchema } from "./schemas";

const rawPrompts = [
  {
    slug: "navy-field-watch-packshot",
    title: "Navy-strap field watch packshot",
    description: "A wet-stone studio packshot for a compact field watch and small hard goods.",
    mediaType: "image",
    category: ["product-photography"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail:
      "https://img.berryon.art/marketing/seo/6dda6ac014be9a05/gpt-image-2/volt-lane-sneakers.webp",
    prompt:
      "Create a premium studio product photo for an original field watch with a brushed steel case, cream dial, navy nylon strap, and water droplets on the lugs. Place it on wet dark stone with a brass flashlight in the background, controlled rim light, and a luxury ecommerce crop. No real brand logos, no watermark, no extra text, no bottles, no skincare, no droppers.",
    suggestedParams: { aspectRatio: "4:3", outputs: 4 },
    aspectRatio: "4 / 3",
    featured: true,
  },
  {
    slug: "minimal-packshot-shadow",
    title: "Minimal packshot with shaped shadow",
    description: "A clean ecommerce packshot with a memorable shadow composition.",
    mediaType: "image",
    category: ["product-photography"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail: "https://cms-assets.youmind.com/media/1777711129817_xev8ss_HHOYQvSWcAAWgkE.jpg",
    prompt:
      "Generate a clean ecommerce packshot for a premium wireless headphone. Preserve crisp product geometry and readable brand-mark zones. Place it on a warm white surface with a precise geometric shadow, subtle reflection, and catalog-ready negative space.",
    suggestedParams: { aspectRatio: "3:4", outputs: 4 },
    aspectRatio: "3 / 4",
  },
  {
    slug: "coffee-table-editorial",
    title: "Coffee table editorial product photo",
    description: "An editorial still life for lifestyle brands and launch pages.",
    mediaType: "image",
    category: ["product-photography"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail: "/prompts/real/coffee-table-editorial.webp",
    prompt:
      "Create a refined coffee table editorial still life for a premium skincare product. Add a magazine, ceramic cup, textured fabric, and late afternoon window light. Keep the product sharp, centered, and visually dominant.",
    suggestedParams: { aspectRatio: "3:2", outputs: 4 },
    aspectRatio: "3 / 2",
  },
  {
    slug: "transparent-object-refraction",
    title: "Transparent object refraction",
    description: "A high-control prompt for glass, perfume, and translucent packaging.",
    mediaType: "image",
    category: ["product-photography"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail: "https://pbs.twimg.com/media/G7Uz7jZXoAAGEV0?format=jpg&name=900x900",
    prompt:
      "Photograph a transparent cosmetic bottle as a premium glass object. Use controlled caustics, crisp edge highlights, black-to-white gradient cards, realistic refraction, and a clean commercial composition.",
    suggestedParams: { aspectRatio: "4:5", outputs: 4 },
    aspectRatio: "4 / 5",
  },
  {
    slug: "ingredient-explosion-layout",
    title: "Running-shoe exploded layout",
    description: "A catalog exploded view with shoe parts arranged around the hero runner.",
    mediaType: "image",
    category: ["product-photography"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail:
      "https://img.berryon.art/marketing/seo/81903b47ab3d0a80/gpt-image-2/harbor-300-exploded.webp",
    prompt:
      "Create a museum exploded-view hero of an original running shoe. Float the laces, padded tongue, mesh upper, heel counter, midsole, sockliner, shank, and outsole in a disciplined vertical composition with thin leader lines, short readable labels, and an archive-catalog mood. No real brand logos, no watermark, no skincare, no bottles, no droppers.",
    suggestedParams: { aspectRatio: "4:5", outputs: 4 },
    aspectRatio: "4 / 5",
  },
  {
    slug: "marketplace-detail-strip",
    title: "Marketplace detail strip",
    description: "A long-form product detail visual for ecommerce listing pages.",
    mediaType: "image",
    category: ["product-photography", "ad-creative"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail: "/prompts/real/marketplace-detail-strip.webp",
    prompt:
      "Design a vertical ecommerce product detail strip for a premium skincare product. Include a hero packshot, three material close-ups, usage context, clear feature callouts, and restrained editable copy zones.",
    suggestedParams: { aspectRatio: "9:16", outputs: 2 },
    aspectRatio: "1024 / 1824",
  },
  {
    slug: "comparison-infographic",
    title: "Comparison infographic",
    description: "A clear two-column visual for explaining tradeoffs or product choices.",
    mediaType: "image",
    category: ["infographic"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2"],
    thumbnail: "/prompts/real/comparison-infographic.webp",
    prompt:
      "Create a polished comparison infographic with two balanced columns, short readable labels, precise icon-like visual cues, and a premium dark editorial style. Keep hierarchy clear for mobile viewing.",
    suggestedParams: { aspectRatio: "4:5", outputs: 3 },
    aspectRatio: "4 / 5",
    featured: true,
  },
  {
    slug: "process-map-infographic",
    title: "Process map infographic",
    description: "A structured step-by-step visual for education or product processes.",
    mediaType: "image",
    category: ["infographic"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2"],
    thumbnail: "/prompts/real/process-map-infographic.webp",
    prompt:
      "Turn the topic into a five-step process infographic. Use numbered stages, compact captions, one visual metaphor per stage, and strong spacing so the result can be read on a phone.",
    suggestedParams: { aspectRatio: "4:5", outputs: 3 },
    aspectRatio: "4 / 5",
  },
  {
    slug: "anatomy-breakdown-poster",
    title: "Anatomy breakdown poster",
    description: "A museum-catalog style breakdown for objects, systems, or concepts.",
    mediaType: "image",
    category: ["infographic"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2"],
    thumbnail: "/prompts/real/anatomy-breakdown-poster.webp",
    prompt:
      "Create a museum catalog style anatomy breakdown poster for the subject. Use exploded-view parts, thin leader lines, concise labels, careful alignment, and a restrained premium print design.",
    suggestedParams: { aspectRatio: "3:4", outputs: 3 },
    aspectRatio: "1024 / 1360",
  },
  {
    slug: "framework-matrix-card",
    title: "Framework matrix card",
    description: "A compact framework visual for strategic concepts and social posts.",
    mediaType: "image",
    category: ["infographic"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2"],
    thumbnail: "/prompts/real/framework-matrix-card.webp",
    prompt:
      "Design a four-quadrant framework card for the topic. Use crisp section labels, minimal supporting icons, a dark professional background, and enough whitespace for legibility.",
    suggestedParams: { aspectRatio: "1:1", outputs: 4 },
    aspectRatio: "1 / 1",
  },
  {
    slug: "timeline-knowledge-card",
    title: "Timeline knowledge card",
    description: "A visual timeline for history, launches, roadmaps, and biographies.",
    mediaType: "image",
    category: ["infographic"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2"],
    thumbnail: "https://cms-assets.youmind.com/media/1776661968404_8a5flm_HGQc_KOaMAA2vt0.jpg",
    prompt:
      "Create a vertical timeline knowledge card with six milestones, concise captions, small supporting visuals, and a refined editorial layout. Make the reading path obvious.",
    suggestedParams: { aspectRatio: "9:16", outputs: 3 },
    aspectRatio: "9 / 16",
  },
  {
    slug: "character-sheet-turnaround",
    title: "Multi-view character sheet",
    description:
      "Generate a consistent front, three-quarter, side, and back character reference sheet with expression and palette callouts.",
    mediaType: "image",
    category: ["ad-creative"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail: "/character-sheet-examples/anime-reference.webp",
    prompt:
      "Use the uploaded image as the exact character reference. Create one professional character sheet with a clean full-body front view, three-quarter view, side profile, and back view, plus three facial expression close-ups and a compact costume, material, and color palette column. Keep exactly one consistent character identity across every panel. Use a neutral studio background, even lighting, clear spacing, and matching scale. Preserve the same face, hairstyle, body proportions, clothing construction, accessories, and colors in every view. Use only short readable labels: Front, 3/4, Side, Back, Expressions, Details, Palette. No overlapping figures, duplicate limbs, pose drift, costume changes, perspective distortion, or decorative scene background.",
    suggestedParams: { aspectRatio: "4:5", outputs: 1 },
    aspectRatio: "4 / 5",
  },
  {
    slug: "portrait-to-chibi",
    title: "Chibi avatar",
    description: "Turn a real portrait into a cute, sticker-like chibi avatar.",
    mediaType: "image",
    category: ["ad-creative"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail: "/tool-examples/cartoon-woman-studio-after-chibi.webp",
    prompt:
      "Use the uploaded photo as the exact source. Redraw the person as a polished chibi avatar with an intentionally oversized head, compact body, rounded simplified facial geometry, expressive eyes, clean thick contours, flat color blocks, and a crisp sticker-like finish. Preserve the person's identity cues, hair, expression, clothing colors, and original setting. Keep the identity adult despite the cute proportions. Do not imitate a named character or studio, and do not make the result photorealistic.",
    suggestedParams: { aspectRatio: "4:5", outputs: 1 },
    aspectRatio: "4 / 5",
  },
  {
    slug: "portrait-to-retro-comic",
    title: "Retro comic",
    description: "Turn a real person and setting into a bold printed comic-book panel.",
    mediaType: "image",
    category: ["ad-creative"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail: "/tool-examples/cartoon-man-city-after-comic.webp",
    prompt:
      "Use the uploaded photo as the exact source. Redraw the person, pose, clothing, and scene as a bold retro comic-book panel with heavy variable black ink contours, angular shadow shapes, Ben-Day halftone dots, screen-printed texture, a limited high-contrast palette, and expressive graphic facial planes. Preserve the person's identity cues and original composition. Keep adult proportions. Do not add speech bubbles or text, and do not make the result photorealistic.",
    suggestedParams: { aspectRatio: "4:5", outputs: 1 },
    aspectRatio: "4 / 5",
  },
  {
    slug: "portrait-to-claymation",
    title: "Claymation",
    description: "Rebuild a real person and scene as a handmade clay stop-motion frame.",
    mediaType: "image",
    category: ["ad-creative"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail: "/tool-examples/cartoon-woman-coast-after-clay.webp",
    prompt:
      "Use the uploaded photo as the exact source. Rebuild the person, pose, clothing, and scene as a handmade clay stop-motion frame with matte modelling clay, visible thumb impressions and sculpting seams, hand-shaped hair, pressed clay textures, a miniature physical set, and slightly imperfect practical lighting. Preserve the person's identity cues and original composition. Keep adult proportions. Do not imitate a named studio, use smooth plastic surfaces, or make the result photorealistic.",
    suggestedParams: { aspectRatio: "4:5", outputs: 1 },
    aspectRatio: "4 / 5",
  },
  {
    slug: "cinematic-product-push-in",
    title: "Cinematic product push-in",
    description: "A video prompt for turning a strong product frame into a premium motion test.",
    mediaType: "video",
    category: ["video"],
    recommendedModel: "seedance-2.0",
    compatibleModels: ["seedance-2.0"],
    thumbnail: "/prompts/real/cinematic-product-push-in-poster.webp",
    prompt:
      "Animate the product frame with a slow cinematic push-in, subtle parallax, controlled reflections, and premium commercial lighting. Keep the product identity and label stable throughout the shot.",
    suggestedParams: { duration: 5, aspectRatio: "16:9" },
    aspectRatio: "16 / 9",
    featured: true,
  },
  {
    slug: "wong-kar-wai-street-motion",
    title: "Moody street motion",
    description: "A cinematic motion direction for fashion and editorial scenes.",
    mediaType: "video",
    category: ["video"],
    recommendedModel: "seedance-2.0",
    compatibleModels: ["seedance-2.0"],
    thumbnail: "/prompts/real/moody-street-motion-poster.webp",
    prompt:
      "Create a moody cinematic street shot with handheld camera drift, wet pavement reflections, neon accents, shallow depth of field, and restrained editorial pacing. Keep the subject face consistent.",
    suggestedParams: { duration: 5, aspectRatio: "16:9" },
    aspectRatio: "16 / 9",
  },
  {
    slug: "motion-graphics-launch",
    title: "Motion graphics launch",
    description: "A short motion graphics direction for launches and paid social hooks.",
    mediaType: "video",
    category: ["video", "ad-creative"],
    recommendedModel: "seedance-2.0",
    compatibleModels: ["seedance-2.0"],
    thumbnail: "/prompts/real/motion-graphics-launch-poster.webp",
    prompt:
      "Create a premium motion graphics launch clip from the product frame. Use clean kinetic typography zones, layered product cutouts, smooth camera moves, and a strong final hero hold.",
    suggestedParams: { duration: 5, aspectRatio: "9:16" },
    aspectRatio: "1024 / 1824",
  },
  {
    slug: "surreal-editorial-motion",
    title: "Surreal editorial motion",
    description: "A more expressive video style for campaign concepts and art direction tests.",
    mediaType: "video",
    category: ["video"],
    recommendedModel: "seedance-2.0",
    compatibleModels: ["seedance-2.0"],
    thumbnail: "/prompts/real/moody-street-motion-poster.webp",
    prompt:
      "Animate the frame as a surreal editorial film moment. Add slow floating elements, precise camera orbit, atmospheric depth, and a polished fashion-campaign mood while preserving the central subject.",
    suggestedParams: { duration: 5, aspectRatio: "16:9" },
    aspectRatio: "16 / 9",
  },
  {
    slug: "social-ad-variant-board",
    title: "Social ad variant board",
    description: "A quick ad concept board for testing hooks and layouts.",
    mediaType: "image",
    category: ["ad-creative"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail: "/prompts/real/social-ad-variant-board.webp",
    prompt:
      "Create a social ad variant board for the product with four distinct concepts: benefit-led, lifestyle, testimonial, and offer-led. Use realistic product placement and concise editable headline areas.",
    suggestedParams: { aspectRatio: "16:9", outputs: 2 },
    aspectRatio: "16 / 9",
    featured: true,
  },
  {
    slug: "paid-social-hook-frame",
    title: "Paid social hook frame",
    description: "A high-contrast first frame for short ads and scroll-stopping creatives.",
    mediaType: "image",
    category: ["ad-creative"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail: "/prompts/real/paid-social-hook-frame.webp",
    prompt:
      "Design a scroll-stopping paid social hook frame for the product. Use one strong visual contrast, a clear editable benefit headline, and a composition that still feels premium rather than loud.",
    suggestedParams: { aspectRatio: "9:16", outputs: 4 },
    aspectRatio: "1024 / 1824",
  },
  {
    slug: "seasonal-campaign-poster",
    title: "Seasonal campaign poster",
    description: "A polished poster direction for launches, drops, and promotions.",
    mediaType: "image",
    category: ["ad-creative"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail:
      "https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case298.jpg",
    prompt:
      "Create a seasonal campaign poster for the product. Use cinematic lighting, restrained typography zones, a clear offer area, and a brand-safe composition suitable for a landing page hero.",
    suggestedParams: { aspectRatio: "2:3", outputs: 3 },
    aspectRatio: "2 / 3",
  },
  {
    slug: "volt-lane-sneakers",
    title: "Racing-sneaker packshot",
    description: "A hard-lit commercial still of cherry-lacquer sneakers on wet black acrylic.",
    mediaType: "image",
    category: ["product-photography"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail: "/gpt-image-2/volt-lane-sneakers.webp",
    prompt:
      'Create a striking commercial packshot of an original racing sneaker named "VOLT LANE". Pair of low-top sneakers in cherry-lacquer leather with cream midsoles, charcoal gum outsoles, and a small cream woven tongue tag reading VOLT LANE. Place them on a wet black acrylic cube with a hard beauty-dish key light, razor rim light, deep shadow, and a luxury ecommerce crop. Photoreal, art-directed, vivid red against black, visible stitching and material texture. No real brand logos, no watermark, no extra text, no bottles, no skincare, no droppers.',
    suggestedParams: { aspectRatio: "4:3", outputs: 4 },
    aspectRatio: "4 / 3",
  },
  {
    slug: "northframe-desk",
    title: "Analog-camera desk still",
    description: "A lived-in creative desk with a compact 35mm camera, film, and coffee.",
    mediaType: "image",
    category: ["product-photography"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail: "/gpt-image-2/northframe-desk.webp",
    prompt:
      'Create a lived-in editorial still life of a creative director\'s desk featuring an original compact 35mm camera named "NORTHFRAME 35". Brushed aluminum body, tan leather half-case, one exposed film canister, a marked-up contact sheet, ceramic espresso cup with a coffee ring, linen cloth, scattered 4x5 polaroids, late afternoon window light from the left, fingerprints on a phone face-down. The camera is sharp and dominant but the scene feels human and publishable, not a catalog. No real brand logos, no magazine mastheads, no watermark, no skincare, no bottles, no droppers.',
    suggestedParams: { aspectRatio: "4:3", outputs: 4 },
    aspectRatio: "4 / 3",
  },
  {
    slug: "harbor-300-exploded",
    title: "Exploded dive-watch schematic",
    description: "A museum exploded view of a mechanical watch — not a five-step process card.",
    mediaType: "image",
    category: ["infographic"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2"],
    thumbnail: "/gpt-image-2/harbor-300-exploded.webp",
    prompt:
      'Create a museum exploded-view of an original mechanical dive watch named "HARBOR 300". The steel case, ceramic bezel, sapphire crystal, gilt rotor, balance wheel, mainspring barrel, and rubber strap float apart in space like a gallery installation. Thin engraved leader lines, short readable labels (CASE, BEZEL, ROTOR, BALANCE, CRYSTAL), charcoal linen backdrop, cinematic museum spotlight, brass and steel material catchlights. Poster-scale schematic that looks collectible and cool, not a corporate slide. No real brand logos, no watermark, no skincare.',
    suggestedParams: { aspectRatio: "3:4", outputs: 3 },
    aspectRatio: "3 / 4",
  },
  {
    slug: "fog-overpass-poster",
    title: "Foggy overpass poster",
    description: "A cinematic night frame: scooter, wet asphalt, and painted wall type.",
    mediaType: "image",
    category: ["ad-creative"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail: "/gpt-image-2/fog-overpass-poster.webp",
    prompt:
      "Create a cinematic poster-scale still: a lone scooter rider paused under a foggy concrete overpass at night. Teal neon from a distant tunnel, sodium streetlamps, rain-slick asphalt reflections, anamorphic bokeh, wet chrome helmet visor, a giant hand-painted film title painted on the abutment wall with weathered letters reading AFTER MIDNIGHT. Atmospheric, scroll-stopping, no stock-photo posing, no smiling model looking at camera, no logos of real brands, no watermark, no extra UI, no skincare.",
    suggestedParams: { aspectRatio: "3:4", outputs: 3 },
    aspectRatio: "3 / 4",
  },
  {
    slug: "ugc-concept-shotlist",
    title: "UGC concept shotlist",
    description: "A compact visual plan for creator-style ads without losing brand quality.",
    mediaType: "image",
    category: ["ad-creative"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2", "nano-banana-2"],
    thumbnail: "/prompts/real/ugc-concept-shotlist.webp",
    prompt:
      "Create a creator-style UGC shotlist board with six frames: unboxing, problem, product close-up, use moment, result, and CTA. Keep it authentic but visually controlled.",
    suggestedParams: { aspectRatio: "16:9", outputs: 2 },
    aspectRatio: "16 / 9",
  },
];

export const prompts = promptSchema.array().parse(
  [...rawPrompts, ...archivePrompts].map((prompt) => ({
    ...prompt,
    recommendedModel:
      prompt.recommendedModel === "gpt-image-2" ? "gpt-image-2.5-flare" : prompt.recommendedModel,
    compatibleModels: [
      ...new Set(
        prompt.compatibleModels.flatMap((model) =>
          model === "gpt-image-2" ? ["gpt-image-2.5-flare", model] : [model],
        ),
      ),
    ],
  })),
);

export function getPromptBySlug(slug: string) {
  return prompts.find((prompt) => prompt.slug === slug);
}

export function getPromptsBySlugs(slugs: string[]) {
  const promptBySlug = new Map(prompts.map((prompt) => [prompt.slug, prompt]));

  return slugs.flatMap((slug) => {
    const prompt = promptBySlug.get(slug);
    return prompt ? [prompt] : [];
  });
}

export function getPromptsByCategory(category: PromptCategory) {
  return prompts.filter((prompt) => prompt.category.includes(category));
}

const fallbackSourceCategoryByCategory: Record<PromptCategory, string> = {
  "ad-creative": "Product / Marketing",
  infographic: "Infographic / Knowledge",
  "product-photography": "Product / Marketing",
  video: "Video / Cinematic",
};

export function getPromptSourceCategory(prompt: (typeof prompts)[number]) {
  const sourceCategory = prompt.suggestedParams.sourceCategory;
  if (typeof sourceCategory === "string" && sourceCategory.trim().length > 0) {
    return sourceCategory.trim();
  }

  return fallbackSourceCategoryByCategory[prompt.category[0]];
}

export function getPromptSourceCategoryGroups() {
  const groups = new Map<string, { label: string; prompts: typeof prompts; slug: string }>();

  for (const prompt of prompts) {
    const label = getPromptSourceCategory(prompt);
    const slug = slugifySourceCategory(label);
    const group = groups.get(label);
    if (group) {
      group.prompts.push(prompt);
      continue;
    }

    groups.set(label, { label, prompts: [prompt], slug });
  }

  return [...groups.values()].sort((first, second) => {
    const countDifference = second.prompts.length - first.prompts.length;
    if (countDifference !== 0) {
      return countDifference;
    }

    return first.label.localeCompare(second.label);
  });
}

function slugifySourceCategory(label: string) {
  return label
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}
