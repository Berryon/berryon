import { type MarketingPrompt, promptSchema } from "./schemas";

const rawInternalToolPrompts = {
  "ai-watermark-remover": [
    {
      slug: "automatic-watermark-cleanup",
      title: "Automatic watermark cleanup",
      description:
        "Detect and remove removable watermarks from an image the user owns or has permission to edit.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2",
      compatibleModels: ["gpt-image-2"],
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
      recommendedModel: "gpt-image-2",
      compatibleModels: ["gpt-image-2"],
      thumbnail: "/cut-paper-collage/editorial-after.webp",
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
      recommendedModel: "gpt-image-2",
      compatibleModels: ["gpt-image-2"],
      thumbnail: "/vintage-poster/tomato-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
} satisfies Record<string, MarketingPrompt[]>;

const internalToolPrompts = Object.fromEntries(
  Object.entries(rawInternalToolPrompts).map(([toolSlug, prompts]) => [
    toolSlug,
    promptSchema.array().parse(prompts),
  ]),
) as Record<string, MarketingPrompt[]>;

export function getInternalToolPrompts(toolSlug: string) {
  return internalToolPrompts[toolSlug] ?? [];
}
