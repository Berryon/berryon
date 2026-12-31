import { z } from "zod";
import { BRAND_FONT_IDS } from "../config/brand-fonts";

const hexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Must be a 6-digit hex color");
export const brandFontIdSchema = z.enum(BRAND_FONT_IDS);

export const brandColorSchema = z.object({
  name: z.string().optional(),
  hex: hexColorSchema,
  usage: z.string().optional(),
});

export const brandKitExtractionSchema = z.object({
  brandName: z.string().nullable(),
  primaryColors: z.array(brandColorSchema.pick({ name: true, hex: true })),
  supportingColors: z.array(brandColorSchema.pick({ name: true, hex: true })),
  guidelineText: z.string(),
});

const manualFields = {
  projectId: z.guid().optional(),
  locale: z.enum(["zh-CN", "en"]).optional(),
};
export const parseBrandManualSchema = z.union([
  z.object({ ...manualFields, file: z.file(), uploadKey: z.never().optional() }),
  z.object({ ...manualFields, file: z.never().optional(), uploadKey: z.string().min(1) }),
]);

export const brandManualParseResponseSchema = z.object({
  brandKit: brandKitExtractionSchema,
  warnings: z.array(z.string()),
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
  projectId: z.guid(),
  brandKitId: z.guid().optional(),
  status: z.enum(["draft", "ready"]),
  identity: z.object({
    name: z.string(),
    positioning: z.string(),
    audience: z.string().optional(),
    personality: z.array(z.string()).default([]),
  }),
  visualDirection: z.object({
    keywords: z.array(z.string()),
    styleSummary: z.string(),
    primaryColors: z.array(brandColorSchema),
    secondaryColors: z.array(brandColorSchema),
    neutralColors: z.array(brandColorSchema).default([]),
    typography: z.object({
      primaryFontId: brandFontIdSchema.optional(),
      fontFamilies: z.array(z.string()).optional(),
      personality: z.string(),
      hierarchyNotes: z.string().optional(),
      headlineFont: z.string().optional(),
      bodyFont: z.string().optional(),
      numericFont: z.string().optional(),
    }),
    graphicLanguage: z
      .object({
        shapes: z.array(z.string()).default([]),
        iconStyle: z.string().default(""),
        textureNotes: z.string().default(""),
        illustrationStyle: z.string().default(""),
      })
      .default({
        shapes: [],
        iconStyle: "",
        textureNotes: "",
        illustrationStyle: "",
      }),
    layoutSystem: z
      .object({
        preferredFormats: z.array(z.string()).default([]),
        composition: z.string().default(""),
        density: z.string().default(""),
        logoPlacement: z.string().default(""),
      })
      .default({
        preferredFormats: [],
        composition: "",
        density: "",
        logoPlacement: "",
      }),
  }),
  voice: z
    .object({
      tone: z.array(z.string()).default([]),
      commonWords: z.array(z.string()).default([]),
      forbiddenWords: z.array(z.string()).default([]),
      headlineStyle: z.string().default(""),
      ctaStyle: z.string().default(""),
    })
    .default({
      tone: [],
      commonWords: [],
      forbiddenWords: [],
      headlineStyle: "",
      ctaStyle: "",
    }),
  references: z.array(brandReferenceSchema),
  constraints: z.object({
    mustUse: z.array(z.string()).optional(),
    avoid: z.array(z.string()),
    priorityRules: z.array(z.string()).default([]),
  }),
  agentSummary: z.object({
    promptPrefix: z.string(),
    referenceStrategy: z.string(),
    negativePrompt: z.string().default(""),
    missingInfoPolicy: z.string().default(""),
    updatedAt: z.string().datetime(),
  }),
});

export const brandKitContentSchema = brandBriefSchema.omit({
  projectId: true,
  brandKitId: true,
});

export const brandContextSchema = z.object({
  brandName: z.string(),
  positioning: z.string(),
  audience: z.string().optional(),
  keywords: z.array(z.string()),
  styleSummary: z.string(),
  colors: z.array(brandColorSchema),
  typography: z.object({
    primaryFontId: brandFontIdSchema.optional(),
    fontFamilies: z.array(z.string()).optional(),
    personality: z.string(),
    hierarchyNotes: z.string().optional(),
    headlineFont: z.string().optional(),
    bodyFont: z.string().optional(),
    numericFont: z.string().optional(),
  }),
  graphicLanguage: z.object({
    shapes: z.array(z.string()),
    iconStyle: z.string(),
    textureNotes: z.string(),
    illustrationStyle: z.string(),
  }),
  layoutSystem: z.object({
    preferredFormats: z.array(z.string()),
    composition: z.string(),
    density: z.string(),
    logoPlacement: z.string(),
  }),
  voice: z.object({
    tone: z.array(z.string()),
    commonWords: z.array(z.string()),
    forbiddenWords: z.array(z.string()),
    headlineStyle: z.string(),
    ctaStyle: z.string(),
  }),
  references: z.array(brandReferenceSchema),
  mustUse: z.array(z.string()),
  avoid: z.array(z.string()),
  priorityRules: z.array(z.string()),
  agentSummary: z.object({
    promptPrefix: z.string(),
    referenceStrategy: z.string(),
    negativePrompt: z.string(),
    missingInfoPolicy: z.string(),
    updatedAt: z.string().datetime(),
  }),
});

export const getBrandBriefSchema = z.object({
  projectId: z.guid(),
});

export const saveBrandBriefSchema = z.object({
  projectId: z.guid(),
  brief: brandBriefSchema,
});

export const listBrandKitsSchema = z.object({});

export const bindBrandKitSchema = z.object({
  projectId: z.guid(),
  brandKitId: z.guid(),
});

export const getBrandKitSchema = z.object({
  brandKitId: z.guid(),
});

export const createBrandKitSchema = z.object({
  content: brandKitContentSchema,
});

export const updateBrandKitSchema = z.object({
  brandKitId: z.guid(),
  content: brandKitContentSchema,
});

export const deleteBrandKitSchema = z.object({
  brandKitId: z.guid(),
});

export const unbindBrandKitSchema = z.object({
  projectId: z.guid(),
});

export const brandKitSummarySchema = z.object({
  id: z.guid(),
  name: z.string(),
  status: z.enum(["draft", "ready"]),
  primaryColors: z.array(brandColorSchema),
  primaryFontId: brandFontIdSchema.optional(),
  projectCount: z.number().int().nonnegative(),
  updatedAt: z.string().datetime(),
});

export const brandKitDetailSchema = z.object({
  id: z.guid(),
  name: z.string(),
  content: brandKitContentSchema,
  projectCount: z.number().int().nonnegative(),
  updatedAt: z.string().datetime(),
});

export const deleteBrandKitResponseSchema = z.object({
  deleted: z.literal(true),
  projectCount: z.number().int().nonnegative(),
});

export const brandBriefResponseSchema = z.object({
  exists: z.boolean(),
  brief: brandBriefSchema.nullable(),
});

export type BrandColor = z.infer<typeof brandColorSchema>;
export type BrandKitExtraction = z.infer<typeof brandKitExtractionSchema>;
export type ParseBrandManual = z.infer<typeof parseBrandManualSchema>;
export type BrandManualParseResponse = z.infer<typeof brandManualParseResponseSchema>;
export type BrandReference = z.infer<typeof brandReferenceSchema>;
export type BrandBrief = z.infer<typeof brandBriefSchema>;
export type BrandKitContent = z.infer<typeof brandKitContentSchema>;
export type BrandKitSummary = z.infer<typeof brandKitSummarySchema>;
export type BrandContext = z.infer<typeof brandContextSchema>;
export type GetBrandBrief = z.infer<typeof getBrandBriefSchema>;
export type SaveBrandBrief = z.infer<typeof saveBrandBriefSchema>;
export type BindBrandKit = z.infer<typeof bindBrandKitSchema>;
export type GetBrandKit = z.infer<typeof getBrandKitSchema>;
export type CreateBrandKit = z.infer<typeof createBrandKitSchema>;
export type UpdateBrandKit = z.infer<typeof updateBrandKitSchema>;
export type DeleteBrandKit = z.infer<typeof deleteBrandKitSchema>;
export type UnbindBrandKit = z.infer<typeof unbindBrandKitSchema>;
export type BrandKitDetail = z.infer<typeof brandKitDetailSchema>;
export type DeleteBrandKitResponse = z.infer<typeof deleteBrandKitResponseSchema>;
export type BrandBriefResponse = z.infer<typeof brandBriefResponseSchema>;
