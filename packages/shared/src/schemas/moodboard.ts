import { z } from "zod";

export const moodboardImageSchema = z.object({
  assetId: z.string().uuid(),
  title: z.string(),
  url: z.string().min(1),
  thumbnailUrl: z.string().nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
});

export const moodboardSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string(),
  tags: z.array(z.string()),
  styleSummary: z.string(),
  imageCount: z.number().int().nonnegative(),
  coverImage: moodboardImageSchema.nullable(),
  previewImages: z.array(moodboardImageSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const moodboardItemSchema = z.object({
  id: z.string().uuid(),
  assetId: z.string().uuid(),
  note: z.string(),
  sortOrder: z.number().int(),
  image: moodboardImageSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const moodboardDetailSchema = moodboardSummarySchema.extend({
  items: z.array(moodboardItemSchema),
});

export const moodboardContextSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  styleSummary: z.string(),
  referenceImages: z.array(z.string().min(1)),
});

export const listMoodboardsSchema = z.object({
  search: z.string().max(255).optional(),
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(100).optional().default(50),
});

export const getMoodboardSchema = z.object({
  moodboardId: z.string().uuid(),
});

export const createMoodboardSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  styleSummary: z.string().trim().max(4000).optional(),
  assetIds: z.array(z.string().uuid()).max(50).optional(),
  coverAssetId: z.string().uuid().optional(),
});

export const updateMoodboardSchema = z.object({
  moodboardId: z.string().uuid(),
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  styleSummary: z.string().trim().max(4000).optional(),
  coverAssetId: z.string().uuid().nullable().optional(),
});

export const deleteMoodboardSchema = z.object({
  moodboardId: z.string().uuid(),
});

export const duplicateMoodboardSchema = z.object({
  moodboardId: z.string().uuid(),
  name: z.string().trim().min(1).max(120).optional(),
});

export const addMoodboardItemsSchema = z.object({
  moodboardId: z.string().uuid(),
  assetIds: z.array(z.string().uuid()).min(1).max(50),
});

export const addMoodboardFromUrlSchema = z.object({
  moodboardId: z.string().uuid(),
  url: z.string().trim().url().max(2048),
  title: z.string().trim().min(1).max(255).optional(),
});

export const removeMoodboardItemsSchema = z.object({
  moodboardId: z.string().uuid(),
  itemIds: z.array(z.string().uuid()).min(1).max(50),
});

export const reorderMoodboardItemsSchema = z.object({
  moodboardId: z.string().uuid(),
  items: z
    .array(
      z.object({
        itemId: z.string().uuid(),
        sortOrder: z.number().int().min(0),
      }),
    )
    .min(1)
    .max(100),
});

export type MoodboardImage = z.infer<typeof moodboardImageSchema>;
export type MoodboardSummary = z.infer<typeof moodboardSummarySchema>;
export type MoodboardItem = z.infer<typeof moodboardItemSchema>;
export type MoodboardDetail = z.infer<typeof moodboardDetailSchema>;
export type MoodboardContext = z.infer<typeof moodboardContextSchema>;
export type ListMoodboards = z.infer<typeof listMoodboardsSchema>;
export type GetMoodboard = z.infer<typeof getMoodboardSchema>;
export type CreateMoodboard = z.infer<typeof createMoodboardSchema>;
export type UpdateMoodboard = z.infer<typeof updateMoodboardSchema>;
export type DeleteMoodboard = z.infer<typeof deleteMoodboardSchema>;
export type DuplicateMoodboard = z.infer<typeof duplicateMoodboardSchema>;
export type AddMoodboardItems = z.infer<typeof addMoodboardItemsSchema>;
export type AddMoodboardFromUrl = z.infer<typeof addMoodboardFromUrlSchema>;
export type RemoveMoodboardItems = z.infer<typeof removeMoodboardItemsSchema>;
export type ReorderMoodboardItems = z.infer<typeof reorderMoodboardItemsSchema>;
