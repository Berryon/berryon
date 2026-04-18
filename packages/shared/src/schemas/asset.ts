import { z } from "zod";
import { ALLOWED_IMAGE_TYPES } from "./ai-image";

export const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/webm"] as const;
export type AllowedVideoType = (typeof ALLOWED_VIDEO_TYPES)[number];

export const ALLOWED_ASSET_MEDIA_TYPES = [...ALLOWED_IMAGE_TYPES, ...ALLOWED_VIDEO_TYPES] as const;
export type AllowedAssetMediaType = (typeof ALLOWED_ASSET_MEDIA_TYPES)[number];

export const MAX_ASSET_IMAGE_SIZE = 10 * 1024 * 1024; // 10 MB
export const MAX_ASSET_VIDEO_SIZE = 200 * 1024 * 1024; // 200 MB
export const MAX_PROMPT_LENGTH = 10_000; // characters

export const STORAGE_LIMITS = {
  free: 1 * 1024 * 1024 * 1024, // 1 GB
  pro: 20 * 1024 * 1024 * 1024, // 20 GB
} as const;
export type StorageTier = keyof typeof STORAGE_LIMITS;

export const ASSET_TYPES = ["image", "video", "prompt"] as const;
export type AssetType = (typeof ASSET_TYPES)[number];

export const assetPresignSchema = z.object({
  contentType: z.enum(ALLOWED_ASSET_MEDIA_TYPES),
  fileSize: z.number().int().positive(),
  filename: z.string().min(1).max(255),
});
export type AssetPresign = z.infer<typeof assetPresignSchema>;

export const assetConfirmSchema = z.object({
  key: z.string().min(1),
  filename: z.string().min(1).max(255),
  contentType: z.enum(ALLOWED_ASSET_MEDIA_TYPES),
  fileSize: z.number().int().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  duration: z.number().int().positive().optional(),
});
export type AssetConfirm = z.infer<typeof assetConfirmSchema>;

export const createPromptAssetSchema = z.object({
  title: z.string().min(1).max(255),
  content: z.string().min(1).max(MAX_PROMPT_LENGTH),
});
export type CreatePromptAsset = z.infer<typeof createPromptAssetSchema>;

export const saveFromCanvasSchema = z.object({
  aiImageId: z.string().uuid(),
  title: z.string().min(1).max(255).optional(),
});
export type SaveFromCanvas = z.infer<typeof saveFromCanvasSchema>;

export const listAssetsSchema = z.object({
  folderId: z.string().uuid().optional(),
  type: z.enum(ASSET_TYPES).optional(),
  search: z.string().max(255).optional(),
  cursor: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(100).optional().default(50),
  trash: z.boolean().optional().default(false),
});
export type ListAssets = z.infer<typeof listAssetsSchema>;

export const updateAssetSchema = z.object({
  assetId: z.string().uuid(),
  title: z.string().min(1).max(255).optional(),
  folderId: z.string().uuid().nullable().optional(),
});
export type UpdateAsset = z.infer<typeof updateAssetSchema>;

export const assetIdsSchema = z.object({
  assetIds: z.array(z.string().uuid()).min(1).max(50),
});
export type AssetIds = z.infer<typeof assetIdsSchema>;

export const insertToCanvasSchema = z.object({
  assetIds: z.array(z.string().uuid()).min(1).max(20),
  projectId: z.string().uuid(),
});
export type InsertToCanvas = z.infer<typeof insertToCanvasSchema>;

export const createFolderSchema = z.object({
  name: z.string().min(1).max(100),
});
export type CreateFolder = z.infer<typeof createFolderSchema>;

export const updateFolderSchema = z.object({
  folderId: z.string().uuid(),
  name: z.string().min(1).max(100).optional(),
  sortOrder: z.number().int().min(0).optional(),
});
export type UpdateFolder = z.infer<typeof updateFolderSchema>;

export const deleteFolderSchema = z.object({
  folderId: z.string().uuid(),
});
export type DeleteFolder = z.infer<typeof deleteFolderSchema>;
