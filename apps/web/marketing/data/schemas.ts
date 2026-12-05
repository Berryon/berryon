import { z } from "zod";

export const seoSchema = z.object({
  title: z.string(),
  description: z.string(),
  canonicalPath: z.string(),
});

export const promptCategorySchema = z.enum([
  "product-photography",
  "infographic",
  "ad-creative",
  "video",
]);

export const promptSchema = z.object({
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  mediaType: z.enum(["image", "video"]),
  category: z.array(promptCategorySchema).min(1),
  recommendedModel: z.string(),
  compatibleModels: z.array(z.string()).min(1),
  thumbnail: z.string(),
  aspectRatio: z.string().default("4 / 5"),
  prompt: z.string(),
  suggestedParams: z.record(z.string(), z.unknown()).default({}),
  featured: z.boolean().default(false),
});

export const faqSchema = z.object({
  question: z.string(),
  answer: z.string(),
});

export const toolPageSchema = z.object({
  slug: z.string(),
  route: z.string(),
  title: z.string(),
  description: z.string(),
  heroMode: z.string(),
  primaryKeyword: z.string(),
  requiresReferenceImage: z.boolean().default(false),
  relatedTools: z.array(z.string()),
  promptPresetIds: z.array(z.string()),
  faqs: z.array(faqSchema).min(1),
  faqTitle: z.string().optional(),
  faqBody: z.string().optional(),
  seo: seoSchema,
});

export const modelPageSchema = z.object({
  slug: z.string(),
  route: z.string(),
  title: z.string(),
  description: z.string(),
  modelId: z.string(),
  bestFor: z.array(z.string()).min(1),
  practicalNotes: z
    .array(
      z.object({
        title: z.string(),
        body: z.string(),
      }),
    )
    .min(1),
  limits: z
    .array(
      z.object({
        title: z.string(),
        body: z.string(),
        href: z.string().startsWith("/").optional(),
      }),
    )
    .min(1),
  referenceLinks: z
    .array(
      z.object({
        source: z.string(),
        title: z.string(),
        href: z.string().url(),
        note: z.string(),
      }),
    )
    .default([]),
  proofs: z
    .array(
      z.object({
        id: z.string(),
        src: z.string(),
        width: z.number().int().positive(),
        height: z.number().int().positive(),
        aspectRatio: z.string(),
        title: z.string(),
        caption: z.string(),
        prompt: z.string(),
      }),
    )
    .default([]),
  relatedTools: z.array(z.string()).min(1),
  relatedPrompts: z.array(z.string()),
  faqs: z.array(faqSchema).min(1).default([]),
  seo: seoSchema,
});

export type MarketingModelPage = z.infer<typeof modelPageSchema>;
export type MarketingPrompt = z.infer<typeof promptSchema>;
export type MarketingToolPage = z.infer<typeof toolPageSchema>;
export type PromptCategory = z.infer<typeof promptCategorySchema>;
