import { archivePrompts } from "./archive-prompts.generated";
import { type PromptCategory, promptSchema } from "./schemas";

const rawPrompts = [
  {
    slug: "navy-field-watch-packshot",
    title: "Navy-strap field watch packshot",
    description: "A wet-stone studio packshot for a compact field watch and small hard goods.",
    mediaType: "image",
    category: ["product-photography"],
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
    thumbnail:
      "https://img.berryon.ai/marketing/seo/6dda6ac014be9a05/gpt-image-2/volt-lane-sneakers.webp",
    prompt:
      "Studio product photograph of an original mechanical field watch with a brushed 316L steel case, matte cream dial, woven navy nylon strap, and fine water droplets beaded on the lugs. Resting on wet honed dark basalt with an out-of-focus brass pocket torch behind it; hard side rim light, crisp contact shadow, and clean commercial framing. No real brand logos, no extra text, no watermark.",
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
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
    thumbnail: "https://cms-assets.youmind.com/media/1777711129817_xev8ss_HHOYQvSWcAAWgkE.jpg",
    prompt:
      "Studio ecommerce packshot of matte graphite over-ear wireless headphones with brushed aluminum yokes and stitched leather earcups, set upright at a slight three-quarter angle on warm off-white plaster. A single hard overhead-left spotlight casts a sharp, architectural diagonal shadow across the surface, leaving generous uncluttered negative space at the top third. Crisp optical focus, subtle metal catchlight, no text, no watermark.",
    suggestedParams: { aspectRatio: "3:4", outputs: 4 },
    aspectRatio: "3 / 4",
  },
  {
    slug: "coffee-table-editorial",
    title: "Coffee table editorial product photo",
    description: "An editorial still life for lifestyle brands and launch pages.",
    mediaType: "image",
    category: ["product-photography"],
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
    thumbnail: "/prompts/real/coffee-table-editorial.webp",
    prompt:
      "Editorial still-life photograph on a low travertine coffee table in late-afternoon window light: an amber-glass apothecary bottle with a blank matte cream paper label stands sharp and dominant near center, flanked by an open linen-bound art monograph, an unglazed stoneware espresso cup, and folded oatmeal linen. Long warm directional shadows, natural film grain, shallow depth of field. No readable text, no logos, no watermark.",
    suggestedParams: { aspectRatio: "3:2", outputs: 4 },
    aspectRatio: "3 / 2",
  },
  {
    slug: "transparent-object-refraction",
    title: "Transparent object refraction",
    description: "A high-control prompt for glass, perfume, and translucent packaging.",
    mediaType: "image",
    category: ["product-photography"],
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
    thumbnail: "https://pbs.twimg.com/media/G7Uz7jZXoAAGEV0?format=jpg&name=900x900",
    prompt:
      "Studio glass-optics photograph of a heavy square clear-glass perfume flacon filled with pale amber liquid and topped with a brushed-brass cylindrical cap, standing on a pale matte limestone plinth. Lit through white diffusion scrims with black negative-fill flags to carve razor-crisp dark glass edges and bright caustic light patterns across the stone. Clean commercial crop, zero glare blowout, no text or watermark.",
    suggestedParams: { aspectRatio: "4:5", outputs: 4 },
    aspectRatio: "4 / 5",
  },
  {
    slug: "ingredient-explosion-layout",
    title: "Running-shoe exploded layout",
    description: "A catalog exploded view with shoe parts arranged around the hero runner.",
    mediaType: "image",
    category: ["product-photography"],
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
    thumbnail:
      "https://img.berryon.ai/marketing/seo/81903b47ab3d0a80/gpt-image-2/harbor-300-exploded.webp",
    prompt:
      "Museum-catalog exploded view of an original technical running shoe against a matte warm-stone backdrop. Separate and suspend the flat woven laces, padded tongue, breathable mesh upper, molded heel counter, EVA midsole, sockliner, carbon shank, and lugged gum outsole along one disciplined vertical axis. Fine hair-thin leader lines with concise uppercase labels (UPPER, MIDSOLE, SHANK, OUTSOLE), crisp overhead studio light, tactile materials. No real brand logos, no watermark.",
    suggestedParams: { aspectRatio: "4:5", outputs: 4 },
    aspectRatio: "4 / 5",
  },
  {
    slug: "marketplace-detail-strip",
    title: "Marketplace detail strip",
    description: "A long-form product detail visual for ecommerce listing pages.",
    mediaType: "image",
    category: ["product-photography", "ad-creative"],
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
    thumbnail: "/prompts/real/marketplace-detail-strip.webp",
    prompt:
      "Vertical 9:16 ecommerce product showcase sheet for a matte-ceramic pour-over coffee kettle on warm limestone: top band features a clean hero three-quarter packshot with open upper-left negative space; middle band pairs two tight macro frames showing the gooseneck spout weld and walnut handle grain; lower band shows hot water pouring in morning side light. Cohesive warm-stone and espresso palette, clean thin grid dividers, no rendered text or fake UI.",
    suggestedParams: { aspectRatio: "9:16", outputs: 2 },
    aspectRatio: "1024 / 1824",
  },
  {
    slug: "comparison-infographic",
    title: "Comparison infographic",
    description: "A clear two-column visual for explaining tradeoffs or product choices.",
    mediaType: "image",
    category: ["infographic"],
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2"],
    thumbnail: "/prompts/real/comparison-infographic.webp",
    prompt:
      "Swiss-grid editorial comparison poster on deep charcoal matte stock comparing two mechanical coffee grinders side by side: left column shows a hand-crank brushed-steel burr grinder (labeled MANUAL), right column shows a compact electric flat-burr grinder (labeled ELECTRIC). Thin off-white hairlines divide three clean rows comparing footprint, burr geometry, and brew workflow with crisp geometric diagrams and generous margins. Restrained warm-ivory and signal-orange accents, legible at phone size, no clutter or 3D gloss.",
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
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2"],
    thumbnail: "/prompts/real/process-map-infographic.webp",
    prompt:
      "Editorial five-step vertical process poster on warm uncoated cream paper illustrating ceramic stoneware production: 01 CLAY, 02 WHEEL, 03 TRIM, 04 GLAZE, 05 KILN. Each stage pairs one tactile flat-ink spot illustration with a bold tabular numeral and a thin connecting flow rule. Limited terracotta, charcoal, and cobalt-blue palette, generous whitespace between rows, clean Swiss typographic rhythm, no decorative clutter or wall mockup.",
    suggestedParams: { aspectRatio: "4:5", outputs: 3 },
    aspectRatio: "4 / 5",
  },
  {
    slug: "anatomy-breakdown-poster",
    title: "Anatomy breakdown poster",
    description: "A museum-catalog style breakdown for objects, systems, or concepts.",
    mediaType: "image",
    category: ["infographic"],
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2"],
    thumbnail: "/prompts/real/anatomy-breakdown-poster.webp",
    prompt:
      "Archival industrial-design breakdown poster on warm off-white cotton paper showing a classic 35mm rangefinder camera disassembled into its core optical and mechanical assemblies: top plate, brass shutter dial, prism viewfinder, 35mm lens elements, aperture blades, and leatherette chassis. Crisp isometric technical rendering, razor-thin leader lines, short uppercase callouts, balanced symmetrical margins, flat full-bleed print with no frame.",
    suggestedParams: { aspectRatio: "3:4", outputs: 3 },
    aspectRatio: "1024 / 1360",
  },
  {
    slug: "framework-matrix-card",
    title: "Framework matrix card",
    description: "A compact framework visual for strategic concepts and social posts.",
    mediaType: "image",
    category: ["infographic"],
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2"],
    thumbnail: "/prompts/real/framework-matrix-card.webp",
    prompt:
      "Minimalist square 2×2 editorial matrix diagram on deep graphite matte stock mapping creative workflow choices across Speed vs. Control. Crisp 1px warm-ivory axes, four clean geometric icon marks (one per quadrant), short uppercase quadrant labels, and one muted amber highlight tile. Disciplined Swiss spacing, generous outer padding, high legibility at mobile thumbnail scale, flat graphic with no bevels or glow effects.",
    suggestedParams: { aspectRatio: "1:1", outputs: 4 },
    aspectRatio: "1 / 1",
  },
  {
    slug: "timeline-knowledge-card",
    title: "Timeline knowledge card",
    description: "A visual timeline for history, launches, roadmaps, and biographies.",
    mediaType: "image",
    category: ["infographic"],
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2"],
    thumbnail: "https://cms-assets.youmind.com/media/1776661968404_8a5flm_HGQc_KOaMAA2vt0.jpg",
    prompt:
      "Vertical 9:16 editorial timeline poster on warm archival paper tracing six decades of portable audio hardware (1970s–2020s) along a clean left-aligned vertical spine. Each milestone pairs a bold year numeral, a crisp flat-shaded industrial silhouette of the device, and a short two-word label. Charcoal ink with muted vermilion milestone markers, calm negative space, flat print composition with zero clutter.",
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
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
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
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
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
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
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
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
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
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
    thumbnail: "/prompts/real/social-ad-variant-board.webp",
    prompt:
      "Four-panel 16:9 creative direction board for an insulated matte-sage stainless travel mug, separated by clean thin ivory gutters: (1) tight studio macro showing brushed steel lid seal, (2) morning commuter hand holding the mug by a sunlit tram window, (3) overhead flat-lay on oak beside a notebook and espresso dripper, (4) clean hero packshot on warm stone with open space at left for ad copy. Cohesive natural daylight across all four frames, no rendered text or badges.",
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
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
    thumbnail: "/prompts/real/paid-social-hook-frame.webp",
    prompt:
      "Vertical 9:16 editorial hero frame for a cobalt-blue anodized aluminum portable speaker suspended just above a dark rippled water surface, catching a single crisp rim highlight and sharp reflection. Keep the upper third calm dark slate so a headline can be overlaid cleanly in post. High-contrast commercial lighting, authentic metal bead-blast texture, no text, no logos, no watermark.",
    suggestedParams: { aspectRatio: "9:16", outputs: 4 },
    aspectRatio: "1024 / 1824",
  },
  {
    slug: "seasonal-campaign-poster",
    title: "Seasonal campaign poster",
    description: "A polished poster direction for launches, drops, and promotions.",
    mediaType: "image",
    category: ["ad-creative"],
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
    thumbnail:
      "https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case298.jpg",
    prompt:
      "Vertical 2:3 autumn launch campaign photograph of a sculptural terracotta wool overcoat draped over a travertine bench in a quiet concrete courtyard. Crisp low afternoon sun casts a sharp diagonal band of light across the fabric weave while the upper wall stays calm and uncluttered for poster typography. Editorial 50mm lens, restrained film grain, no text, no logos, no watermark.",
    suggestedParams: { aspectRatio: "2:3", outputs: 3 },
    aspectRatio: "2 / 3",
  },
  {
    slug: "volt-lane-sneakers",
    title: "Racing-sneaker packshot",
    description: "A hard-lit commercial still of cherry-lacquer sneakers on wet black acrylic.",
    mediaType: "image",
    category: ["product-photography"],
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
    thumbnail: "/gpt-image-2/volt-lane-sneakers.webp",
    prompt:
      'Commercial packshot of an original racing sneaker named "VOLT LANE": a pair of low-top sneakers in cherry-lacquer leather with cream midsoles, charcoal gum outsoles, and a small cream woven tongue tag reading VOLT LANE. Resting on a wet black acrylic cube under a hard beauty-dish key light and razor rim light, deep shadow, luxury ecommerce crop. Vivid red against black, visible stitching and material texture. No real brand logos, no extra text, no watermark.',
    suggestedParams: { aspectRatio: "4:3", outputs: 4 },
    aspectRatio: "4 / 3",
  },
  {
    slug: "northframe-desk",
    title: "Analog-camera desk still",
    description: "A lived-in creative desk with a compact 35mm camera, film, and coffee.",
    mediaType: "image",
    category: ["product-photography"],
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
    thumbnail: "/gpt-image-2/northframe-desk.webp",
    prompt:
      'Lived-in editorial still life of a creative director\'s desk featuring an original compact 35mm camera named "NORTHFRAME 35". Brushed aluminum body, tan leather half-case, one exposed film canister, a marked-up contact sheet, ceramic espresso cup with a coffee ring, linen cloth, scattered 4x5 polaroids, late afternoon window light from the left, fingerprints on a face-down phone. The camera stays sharp and dominant while the scene feels human and publishable. No real brand logos, no magazine mastheads, no watermark.',
    suggestedParams: { aspectRatio: "4:3", outputs: 4 },
    aspectRatio: "4 / 3",
  },
  {
    slug: "harbor-300-exploded",
    title: "Exploded dive-watch schematic",
    description: "A museum exploded view of a mechanical watch — not a five-step process card.",
    mediaType: "image",
    category: ["infographic"],
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2"],
    thumbnail: "/gpt-image-2/harbor-300-exploded.webp",
    prompt:
      'Museum exploded-view schematic of an original mechanical dive watch named "HARBOR 300". The steel case, ceramic bezel, sapphire crystal, gilt rotor, balance wheel, mainspring barrel, and rubber strap float apart in disciplined vertical alignment against a charcoal linen backdrop under a gallery spotlight. Thin engraved leader lines, short readable labels (CASE, BEZEL, ROTOR, BALANCE, CRYSTAL), crisp brass and steel catchlights. Collectible poster scale, no real brand logos, no watermark.',
    suggestedParams: { aspectRatio: "3:4", outputs: 3 },
    aspectRatio: "3 / 4",
  },
  {
    slug: "fog-overpass-poster",
    title: "Foggy overpass poster",
    description: "A cinematic night frame: scooter, wet asphalt, and painted wall type.",
    mediaType: "image",
    category: ["ad-creative"],
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
    thumbnail: "/gpt-image-2/fog-overpass-poster.webp",
    prompt:
      "Cinematic poster-scale night still: a lone scooter rider paused under a foggy concrete overpass. Teal neon from a distant tunnel, warm sodium streetlamps, rain-slick asphalt reflections, subtle anamorphic bokeh, wet chrome helmet visor, and a giant weathered film title painted directly onto the concrete abutment reading AFTER MIDNIGHT. Atmospheric and candid, no stock posing, no real brand logos, no watermark or UI chrome.",
    suggestedParams: { aspectRatio: "3:4", outputs: 3 },
    aspectRatio: "3 / 4",
  },
  {
    slug: "ugc-concept-shotlist",
    title: "UGC concept shotlist",
    description: "A compact visual plan for creator-style ads without losing brand quality.",
    mediaType: "image",
    category: ["ad-creative"],
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare", "nano-banana-2.1"],
    thumbnail: "/prompts/real/ugc-concept-shotlist.webp",
    prompt:
      "Six-frame 16:9 director's contact sheet in natural handheld daylight for a compact desk lamp launch: (1) hands lifting the corrugated kraft box lid, (2) cluttered dark desk before setup, (3) close-up clicking the brass dimmer switch, (4) warm pool of light across an open sketchbook, (5) creator working comfortably at dusk, (6) clean wide desk shot with calm wall space at right. Authentic 35mm documentary color, consistent lamp geometry across all six panels, no text overlays or watermarks.",
    suggestedParams: { aspectRatio: "16:9", outputs: 2 },
    aspectRatio: "16 / 9",
  },
];

export const prompts = promptSchema.array().parse(
  [...rawPrompts, ...archivePrompts].map((prompt) => ({
    ...prompt,
    recommendedModel:
      prompt.recommendedModel === "gpt-image-2" ? "gpt-image-2.6-flare" : prompt.recommendedModel,
    compatibleModels: [
      ...new Set(
        prompt.compatibleModels.flatMap((model) =>
          model === "gpt-image-2" ? ["gpt-image-2.6-flare", model] : [model],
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
