import { designStyleSlugs } from "./design-style-tools";
import { photoArtSlugs } from "./photo-art-tools";
import { type MarketingPrompt, promptSchema } from "./schemas";

const rawInternalToolPrompts = {
  ...Object.fromEntries(
    photoArtSlugs.map((slug) => [
      slug,
      [
        {
          slug,
          title: slug,
          description: "Transform your photo into a painted image.",
          mediaType: "image",
          category: ["ad-creative"],
          recommendedModel: "gpt-image-2.5-flare",
          compatibleModels: ["gpt-image-2.5-flare"],
          thumbnail: `/${slug}/example-1.webp`,
          prompt: "",
          suggestedParams: { aspectRatio: "auto", outputs: 1 },
          aspectRatio: "3 / 2",
          featured: false,
        } satisfies MarketingPrompt,
      ],
    ]),
  ),
  ...Object.fromEntries(
    designStyleSlugs.map((slug) => {
      const name = slug === "ai-dreamcore-generator" ? "dreamcore" : "fauvism";
      return [
        slug,
        [
          {
            slug: `photo-to-${name}`,
            title: name,
            description: `Transform one photo into ${name} style.`,
            mediaType: "image",
            category: ["ad-creative"],
            recommendedModel: "gpt-image-2.5-flare",
            compatibleModels: ["gpt-image-2.5-flare"],
            thumbnail: `/design-tools/${name}-result.webp`,
            prompt: "",
            suggestedParams: { aspectRatio: "auto", outputs: 1 },
            aspectRatio: "4 / 5",
            featured: false,
          } satisfies MarketingPrompt,
        ],
      ];
    }),
  ),
  "ai-watermark-remover": [
    {
      slug: "automatic-watermark-cleanup",
      title: "Automatic watermark cleanup",
      description:
        "Detect and remove removable watermarks from an image the user owns or has permission to edit.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/prompts/real/ai-watermark-remover-real-watermarks.svg",
      prompt: "",
      suggestedParams: { aspectRatio: "4:3", outputs: 1 },
      aspectRatio: "4 / 3",
      featured: false,
    },
  ],
  "cut-paper-collage-maker": [
    {
      slug: "photo-to-minimalist-cut-paper-collage",
      title: "Minimalist cut paper collage",
      description:
        "Reduce one photo to a few recognizable paper shapes, dry-brush marks, and calm negative space.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/style-collection/collage-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-vintage-poster-maker": [
    {
      slug: "photo-to-vintage-poster",
      title: "Vintage print poster",
      description: "Turn one photo into a tactile mid-century print poster.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/style-collection/vintage-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-risograph-generator": [
    {
      slug: "photo-to-risograph",
      title: "Risograph print",
      description: "Turn one photo into a fluorescent risograph print with offset spot inks.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/risograph/watermelon-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-cyanotype-generator": [
    {
      slug: "photo-to-cyanotype",
      title: "Cyanotype photogram",
      description: "Turn one photo into a Prussian-blue cyanotype photogram on textured paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/cyanotype/lace-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-stipple-generator": [
    {
      slug: "photo-to-stipple",
      title: "Ink stipple drawing",
      description: "Turn one photo into classical ink stipple / pointillism on paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/stipple/portrait-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-woodcut-generator": [
    {
      slug: "photo-to-woodcut",
      title: "Woodcut relief print",
      description: "Turn one photo into a classical woodcut / relief print on cream paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/woodcut/lighthouse-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-etching-generator": [
    {
      slug: "photo-to-etching",
      title: "Intaglio etching print",
      description:
        "Turn one photo into a classical intaglio / copper-plate etching on cream paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/etching/owl-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-linocut-generator": [
    {
      slug: "photo-to-linocut",
      title: "Linoleum block print",
      description: "Turn one photo into a classical linocut / linoleum block print on cream paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/linocut/fox-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-silkscreen-generator": [
    {
      slug: "photo-to-silkscreen",
      title: "Silkscreen print",
      description:
        "Turn one photo into a classical silkscreen / screen-print on cream or poster paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/silkscreen/guitar-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "photo-to-anime": [
    {
      slug: "photo-to-anime-redraw",
      title: "Photo to anime",
      description: "Turn one portrait into a polished anime frame.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/style-collection/anime-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "photo-to-comic": [
    {
      slug: "photo-to-western-comic",
      title: "Photo to Western comic",
      description: "Turn one portrait into inked Western comic art.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/style-collection/comic-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-claymation-filter": [
    {
      slug: "photo-to-claymation",
      title: "Photo to claymation",
      description: "Turn a person, pet, or still life into a handmade stop-motion clay scene.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/cartoon-styles/clay-pet.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
} satisfies Record<string, MarketingPrompt[]>;

const fixedStyleToolSlugs = new Set([
  ...photoArtSlugs,
  ...designStyleSlugs,
  "ai-vintage-poster-maker",
  "ai-risograph-generator",
  "ai-cyanotype-generator",
  "ai-stipple-generator",
  "ai-woodcut-generator",
  "ai-etching-generator",
  "ai-linocut-generator",
  "ai-silkscreen-generator",
  "cut-paper-collage-maker",
  "photo-to-anime",
  "photo-to-comic",
  "ai-claymation-filter",
]);

const internalToolPrompts = Object.fromEntries(
  Object.entries(rawInternalToolPrompts).map(([toolSlug, prompts]) => [
    toolSlug,
    promptSchema.array().parse(prompts),
  ]),
) as Record<string, MarketingPrompt[]>;

export function getInternalToolPrompts(toolSlug: string) {
  return internalToolPrompts[toolSlug] ?? [];
}

export function isFixedStyleMarketingTool(toolSlug: string) {
  return fixedStyleToolSlugs.has(toolSlug);
}
