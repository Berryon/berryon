import { z } from "zod";
import { ALLOWED_IMAGE_TYPES } from "./ai-image";
import { ALLOWED_VIDEO_TYPES, MAX_VIDEO_UPLOAD_SIZE } from "./ai-video";

export const ALLOWED_AUDIO_TYPES = [
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/ogg",
  "audio/mp4",
  "audio/aac",
  "audio/webm",
] as const;

export const ALLOWED_ASSET_MEDIA_TYPES = [
  ...ALLOWED_IMAGE_TYPES,
  ...ALLOWED_VIDEO_TYPES,
  ...ALLOWED_AUDIO_TYPES,
] as const;
export type AllowedAssetMediaType = (typeof ALLOWED_ASSET_MEDIA_TYPES)[number];

export const MAX_ASSET_IMAGE_SIZE = 20 * 1024 * 1024; // 20 MB
export const MAX_ASSET_VIDEO_SIZE = MAX_VIDEO_UPLOAD_SIZE;
export const MAX_ASSET_AUDIO_SIZE = 30 * 1024 * 1024; // 30 MB
export const MAX_PROMPT_LENGTH = 10_000; // characters

export const ASSET_TYPES = ["image", "video", "audio", "prompt"] as const;
export type AssetType = (typeof ASSET_TYPES)[number];

export const assetPresignSchema = z.object({
  // Omitted/null = personal library; set = the team library the caller is a member of.
  teamId: z.uuid().optional(),
  contentType: z.enum(ALLOWED_ASSET_MEDIA_TYPES),
  fileSize: z.number().int().positive(),
  filename: z.string().min(1).max(255),
});
export type AssetPresign = z.infer<typeof assetPresignSchema>;

export const assetConfirmSchema = z
  .object({
    teamId: z.uuid().optional(),
    key: z.string().min(1),
    filename: z.string().min(1).max(255),
    contentType: z.enum(ALLOWED_ASSET_MEDIA_TYPES),
    fileSize: z.number().int().positive(),
    // Audio assets have no intrinsic width/height; image and video assets still require them below.
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    duration: z.number().int().positive().optional(),
    // SHA-256 of the uploaded bytes; lets confirm reuse an identical existing asset.
    contentHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .superRefine((value, ctx) => {
    const limit = value.contentType.startsWith("video/")
      ? MAX_ASSET_VIDEO_SIZE
      : value.contentType.startsWith("audio/")
        ? MAX_ASSET_AUDIO_SIZE
        : MAX_ASSET_IMAGE_SIZE;
    if (value.fileSize > limit)
      ctx.addIssue({ code: "custom", path: ["fileSize"], message: "File size exceeds limit" });
    if (value.contentType.startsWith("audio/")) return;
    if (value.width === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["width"],
        message: "Image and video uploads need a width",
      });
    }
    if (value.height === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["height"],
        message: "Image and video uploads need a height",
      });
    }
  });
export type AssetConfirm = z.infer<typeof assetConfirmSchema>;

export const createPromptAssetSchema = z.object({
  teamId: z.uuid().optional(),
  title: z.string().min(1).max(255),
  content: z.string().min(1).max(MAX_PROMPT_LENGTH),
});
export type CreatePromptAsset = z.infer<typeof createPromptAssetSchema>;

export const saveFromCanvasSchema = z.object({
  teamId: z.uuid().optional(),
  aiImageId: z.guid(),
  title: z.string().min(1).max(255).optional(),
  folderId: z.guid().nullable().optional(),
});
export type SaveFromCanvas = z.infer<typeof saveFromCanvasSchema>;

export const copyAssetSchema = z.object({
  teamId: z.uuid().optional(),
  assetId: z.guid(),
  folderId: z.guid().nullable(),
  copyId: z.guid(),
});
export type CopyAsset = z.infer<typeof copyAssetSchema>;

export const copyAssetToCanvasSchema = z.object({
  teamId: z.uuid().optional(),
  assetId: z.guid(),
  projectId: z.guid(),
});
export type CopyAssetToCanvas = z.infer<typeof copyAssetToCanvasSchema>;

export const listAssetsSchema = z.object({
  teamId: z.uuid().optional(),
  // Omitted: all folders; null: unfiled assets only; UUID: that folder only.
  folderId: z.guid().nullable().optional(),
  type: z.enum(ASSET_TYPES).optional(),
  search: z.string().max(255).optional(),
  // Restrict to assets marked as favorites; composes with folderId/search/type.
  favoriteOnly: z.boolean().optional(),
  cursor: z.guid().optional(),
  limit: z.number().int().min(1).max(100).optional().default(50),
});
export type ListAssets = z.infer<typeof listAssetsSchema>;

export const updateAssetSchema = z.object({
  teamId: z.uuid().optional(),
  assetId: z.guid(),
  title: z.string().min(1).max(255).optional(),
  folderId: z.guid().nullable().optional(),
  isFavorite: z.boolean().optional(),
  // Backfill-only media dimensions for legacy rows; the route never overwrites known dimensions.
  width: z.number().int().positive().max(100_000).optional(),
  height: z.number().int().positive().max(100_000).optional(),
});
export type UpdateAsset = z.infer<typeof updateAssetSchema>;

export const assetIdsSchema = z.object({
  teamId: z.uuid().optional(),
  assetIds: z.array(z.guid()).min(1).max(50),
});
export type AssetIds = z.infer<typeof assetIdsSchema>;

export const createFolderSchema = z.object({
  teamId: z.uuid().optional(),
  name: z.string().min(1).max(100),
  parentId: z.guid().nullable().optional(),
});
export type CreateFolder = z.infer<typeof createFolderSchema>;

export const updateFolderSchema = z.object({
  teamId: z.uuid().optional(),
  folderId: z.guid(),
  name: z.string().min(1).max(100).optional(),
  sortOrder: z.number().int().min(0).optional(),
  parentId: z.guid().nullable().optional(),
});
export type UpdateFolder = z.infer<typeof updateFolderSchema>;

export const deleteFolderSchema = z.object({
  teamId: z.uuid().optional(),
  folderId: z.guid(),
});
export type DeleteFolder = z.infer<typeof deleteFolderSchema>;

export const listFoldersSchema = z.object({ teamId: z.uuid().optional() });
export type ListFolders = z.infer<typeof listFoldersSchema>;
export const initializeFoldersSchema = z.object({ teamId: z.uuid().optional() });
export type InitializeFolders = z.infer<typeof initializeFoldersSchema>;

export const folderContentsSchema = z.object({
  teamId: z.uuid().optional(),
  folderId: z.guid(),
});
export type FolderContents = z.infer<typeof folderContentsSchema>;

export const copyFolderSchema = z.object({
  teamId: z.uuid().optional(),
  folderId: z.guid(),
  parentId: z.guid().nullable(),
  copyId: z.guid(),
});
export type CopyFolder = z.infer<typeof copyFolderSchema>;

export const deleteFolderTreeSchema = z.object({
  teamId: z.uuid().optional(),
  folderId: z.guid(),
});
export type DeleteFolderTree = z.infer<typeof deleteFolderTreeSchema>;
