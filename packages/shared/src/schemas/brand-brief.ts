import { z } from "zod";

const hexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Must be a 6-digit hex color");

export const brandColorSchema = z.object({
  name: z.string().optional(),
  hex: hexColorSchema,
  usage: z.string().optional(),
});

export const brandReferenceSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["logo", "product", "mood", "layout", "other"]),
  url: z.string().min(1),
  note: z.string().optional(),
  useAsGenerationReference: z.boolean(),
});

export const brandBriefSchema = z.object({
  version: z.literal(1),
  projectId: z.string().uuid(),
  brandKitId: z.string().optional(),
  status: z.enum(["draft", "ready"]),
  identity: z.object({
    name: z.string(),
    positioning: z.string(),
    audience: z.string().optional(),
  }),
  visualDirection: z.object({
    keywords: z.array(z.string()),
    styleSummary: z.string(),
    primaryColors: z.array(brandColorSchema),
    secondaryColors: z.array(brandColorSchema),
    typography: z.object({
      fontFamilies: z.array(z.string()).optional(),
      personality: z.string(),
      hierarchyNotes: z.string().optional(),
    }),
  }),
  references: z.array(brandReferenceSchema),
  constraints: z.object({
    mustUse: z.array(z.string()).optional(),
    avoid: z.array(z.string()),
  }),
  agentSummary: z.object({
    promptPrefix: z.string(),
    referenceStrategy: z.string(),
    updatedAt: z.string().datetime(),
  }),
});

export const brandContextSchema = z.object({
  brandName: z.string(),
  positioning: z.string(),
  audience: z.string().optional(),
  keywords: z.array(z.string()),
  styleSummary: z.string(),
  colors: z.array(brandColorSchema),
  typography: z.object({
    fontFamilies: z.array(z.string()).optional(),
    personality: z.string(),
    hierarchyNotes: z.string().optional(),
  }),
  references: z.array(brandReferenceSchema),
  mustUse: z.array(z.string()),
  avoid: z.array(z.string()),
  agentSummary: z.object({
    promptPrefix: z.string(),
    referenceStrategy: z.string(),
    updatedAt: z.string().datetime(),
  }),
});

export const getBrandBriefSchema = z.object({
  projectId: z.string().uuid(),
});

export const saveBrandBriefSchema = z.object({
  projectId: z.string().uuid(),
  brief: brandBriefSchema,
});

export const brandBriefResponseSchema = z.object({
  exists: z.boolean(),
  brief: brandBriefSchema.nullable(),
});

export type BrandColor = z.infer<typeof brandColorSchema>;
export type BrandReference = z.infer<typeof brandReferenceSchema>;
export type BrandBrief = z.infer<typeof brandBriefSchema>;
export type BrandContext = z.infer<typeof brandContextSchema>;
export type GetBrandBrief = z.infer<typeof getBrandBriefSchema>;
export type SaveBrandBrief = z.infer<typeof saveBrandBriefSchema>;
export type BrandBriefResponse = z.infer<typeof brandBriefResponseSchema>;
