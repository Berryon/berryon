import { z } from "zod";

import { profileHandleSchema, profileWebsiteSchema } from "./user";

const requiredUnknownSchema = z.unknown().refine((value) => value !== undefined, "Required");

export const exploreMediaTypeSchema = z.enum(["image", "video"]);
export type ExploreMediaType = z.infer<typeof exploreMediaTypeSchema>;

export const explorePromptVisibilitySchema = z.enum(["public", "hidden"]);
export type ExplorePromptVisibility = z.infer<typeof explorePromptVisibilitySchema>;

export const exploreReferencesVisibilitySchema = z.enum(["public", "hidden"]);
export type ExploreReferencesVisibility = z.infer<typeof exploreReferencesVisibilitySchema>;

export const exploreCategorySlugSchema = z.string().trim().min(1).max(80);
export type ExploreCategorySlug = z.infer<typeof exploreCategorySlugSchema>;

export const exploreCategorySchema = z.object({
  slug: exploreCategorySlugSchema,
  labelZh: z.string().trim().min(1).max(80),
  labelEn: z.string().trim().min(1).max(120),
  descriptionZh: z.string().trim().max(300).nullable(),
  descriptionEn: z.string().trim().max(300).nullable(),
  sortOrder: z.number().int().nonnegative(),
  isActive: z.boolean(),
});
export type ExploreCategory = z.infer<typeof exploreCategorySchema>;

export const listExploreCategoriesResponseSchema = z.object({
  categories: z.array(exploreCategorySchema),
});
export type ListExploreCategoriesResponse = z.infer<typeof listExploreCategoriesResponseSchema>;

export const exploreWorkSummarySchema = z.object({
  id: z.string().uuid(),
  slug: z.string().min(1),
  title: z.string(),
  description: z.string().nullable(),
  category: z.string().nullable(),
  publicCategorySlug: exploreCategorySlugSchema.nullable(),
  tags: z.array(z.string()),
  coverAssetId: z.string().uuid().nullable(),
  coverUrl: z.string().url().nullable(),
  coverWidth: z.number().int().positive().nullable(),
  coverHeight: z.number().int().positive().nullable(),
  mediaCount: z.number().int().nonnegative(),
  remixAllowed: z.boolean(),
  author: z.object({
    id: z.string(),
    name: z.string().nullable(),
    image: z.string().url().nullable(),
  }),
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
});
export type ExploreWorkSummary = z.infer<typeof exploreWorkSummarySchema>;

export const exploreReferenceSummarySchema = z.object({
  mediaId: z.string().uuid(),
  url: z.string().url(),
  mediaType: exploreMediaTypeSchema,
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
});
export type ExploreReferenceSummary = z.infer<typeof exploreReferenceSummarySchema>;

export const exploreAssetDetailSchema = z.object({
  id: z.string().uuid(),
  workId: z.string().uuid(),
  generationTaskId: z.string().uuid().nullable(),
  mediaId: z.string().uuid(),
  mediaType: exploreMediaTypeSchema,
  url: z.string().url(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  duration: z.number().int().nonnegative().nullable(),
  title: z.string().nullable(),
  sortOrder: z.number().int().nonnegative(),
  prompt: z.string().nullable(),
  provider: z.string(),
  providerModel: z.string(),
  requestPayload: requiredUnknownSchema.nullable(),
  references: z.array(exploreReferenceSummarySchema),
  createdAt: z.string().datetime({ offset: true }),
});
export type ExploreAssetDetail = z.infer<typeof exploreAssetDetailSchema>;

export const exploreWorkDetailSchema = exploreWorkSummarySchema.extend({
  promptVisibility: explorePromptVisibilitySchema,
  referencesVisibility: exploreReferencesVisibilitySchema,
  assets: z.array(exploreAssetDetailSchema),
});
export type ExploreWorkDetail = z.infer<typeof exploreWorkDetailSchema>;

export const listExploreWorksSchema = z.object({
  cursor: z.string().nullable().default(null),
  size: z.number().int().positive().max(50).default(20),
  category: z.string().min(1).max(80).optional(),
  publicCategorySlug: exploreCategorySlugSchema.optional(),
  tag: z.string().min(1).max(80).optional(),
});
export type ListExploreWorks = z.infer<typeof listExploreWorksSchema>;

export const listExploreWorksResponseSchema = z.object({
  works: z.array(exploreWorkSummarySchema),
  nextCursor: z.string().nullable(),
});
export type ListExploreWorksResponse = z.infer<typeof listExploreWorksResponseSchema>;

export const getProfileDetailSchema = z.object({
  handle: profileHandleSchema,
  cursor: z.string().nullable().default(null),
  size: z.number().int().positive().max(50).default(20),
});
export type GetProfileDetail = z.infer<typeof getProfileDetailSchema>;

export const profileDetailSchema = z.object({
  id: z.string(),
  handle: profileHandleSchema,
  name: z.string().nullable(),
  image: z.string().url().nullable(),
  bio: z.string().nullable(),
  website: profileWebsiteSchema.nullable(),
  postCount: z.number().int().nonnegative(),
  isOwner: z.boolean(),
  works: z.array(exploreWorkSummarySchema),
  nextCursor: z.string().nullable(),
});
export type ProfileDetail = z.infer<typeof profileDetailSchema>;

export const getProfileDetailResponseSchema = profileDetailSchema;
export type GetProfileDetailResponse = z.infer<typeof getProfileDetailResponseSchema>;

export const getExploreWorkDetailSchema = z.object({
  workId: z.string().uuid().optional(),
  slug: z.string().min(1).max(140).optional(),
  assetId: z.string().uuid().optional(),
});
export type GetExploreWorkDetail = z.infer<typeof getExploreWorkDetailSchema>;

export const getExploreWorkDetailResponseSchema = z.object({
  work: exploreWorkDetailSchema,
});
export type GetExploreWorkDetailResponse = z.infer<typeof getExploreWorkDetailResponseSchema>;

export const publishExploreAssetSelectionSchema = z.object({
  taskId: z.string().uuid(),
  mediaId: z.string().uuid(),
  title: z.string().max(120).optional(),
});
export type PublishExploreAssetSelection = z.infer<typeof publishExploreAssetSelectionSchema>;

export const publishExploreWorkSchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional(),
  category: z.string().trim().max(80).optional(),
  publicCategorySlug: exploreCategorySlugSchema.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  promptVisibility: explorePromptVisibilitySchema.default("public"),
  referencesVisibility: exploreReferencesVisibilitySchema.default("hidden"),
  remixAllowed: z.boolean().default(true),
  selectedAssets: z.array(publishExploreAssetSelectionSchema).min(1).max(24),
  coverMediaId: z.string().uuid().optional(),
});
export type PublishExploreWork = z.infer<typeof publishExploreWorkSchema>;

export const publishExploreWorkResponseSchema = z.object({
  work: exploreWorkDetailSchema,
});
export type PublishExploreWorkResponse = z.infer<typeof publishExploreWorkResponseSchema>;

export const updateExploreWorkSchema = z.object({
  workId: z.string().uuid(),
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  category: z.string().trim().max(80).nullable().optional(),
  publicCategorySlug: exploreCategorySlugSchema.nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(8).optional(),
  promptVisibility: explorePromptVisibilitySchema.optional(),
  referencesVisibility: exploreReferencesVisibilitySchema.optional(),
  remixAllowed: z.boolean().optional(),
  coverAssetId: z.string().uuid().nullable().optional(),
});
export type UpdateExploreWork = z.infer<typeof updateExploreWorkSchema>;

export const deleteExploreWorkSchema = z.object({
  workId: z.string().uuid(),
});
export type DeleteExploreWork = z.infer<typeof deleteExploreWorkSchema>;

export const listExploreProjectMediaSchema = z.object({
  workId: z.string().uuid(),
  cursor: z.string().nullable().default(null),
  size: z.number().int().positive().max(50).default(20),
});
export type ListExploreProjectMedia = z.infer<typeof listExploreProjectMediaSchema>;

export const updateExploreAssetsSchema = z
  .object({
    workId: z.string().uuid(),
    selectedMedia: z
      .array(
        z.object({
          mediaId: z.string().uuid(),
          title: z.string().trim().max(120).optional(),
        }),
      )
      .min(1)
      .max(24),
    coverMediaId: z.string().uuid().optional(),
  })
  .refine(
    (data) =>
      data.coverMediaId === undefined ||
      data.selectedMedia.some((media) => media.mediaId === data.coverMediaId),
    "Cover media must be included in selected media",
  );
export type UpdateExploreAssets = z.infer<typeof updateExploreAssetsSchema>;

export const saveExploreWorkSchema = z.object({
  workId: z.string().uuid(),
  assetId: z.string().uuid().optional(),
});
export type SaveExploreWork = z.infer<typeof saveExploreWorkSchema>;

export const saveExploreWorkResponseSchema = z.object({
  saved: z.boolean(),
  userId: z.string(),
  workId: z.string().uuid(),
  assetId: z.string().uuid().nullable(),
});
export type SaveExploreWorkResponse = z.infer<typeof saveExploreWorkResponseSchema>;

export const remixExploreAssetSchema = z.object({
  assetId: z.string().uuid(),
});
export type RemixExploreAsset = z.infer<typeof remixExploreAssetSchema>;

export const remixExploreAssetResponseSchema = z.object({
  assetId: z.string().uuid(),
  projectId: z.string().uuid(),
  requestPayload: requiredUnknownSchema,
  provider: z.string(),
  providerModel: z.string(),
});
export type RemixExploreAssetResponse = z.infer<typeof remixExploreAssetResponseSchema>;

export const openExploreAsCanvasResponseSchema = z.object({});
export type OpenExploreAsCanvasResponse = z.infer<typeof openExploreAsCanvasResponseSchema>;
