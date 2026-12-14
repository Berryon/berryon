import { z } from "zod";

/**
 * AI Video upload schemas
 * For user-uploaded videos on the canvas (drag/paste).
 * AI video generation uses schemas in ai-image.ts (generateVideoSchema / videoModelSchema).
 */

/** Direct browser-to-storage uploads. */
export const MAX_VIDEO_UPLOAD_SIZE = 100 * 1024 * 1024;

/** Provider adapters buffer reference clips in memory, independently of upload admission. */
export const MAX_BUFFERED_VIDEO_REFERENCE_SIZE = 50 * 1024 * 1024;

/**
 * Allowed MIME types for video upload.
 * Note: .mov uses the standard "video/quicktime" MIME type, not "video/mov".
 */
export const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"] as const;

export type AllowedVideoType = (typeof ALLOWED_VIDEO_TYPES)[number];

/**
 * Schema for requesting a presigned video upload URL.
 * Client will use the returned URL to PUT directly to R2.
 */
export const presignVideoUploadSchema = z.object({
  projectId: z.guid(),
  filename: z.string().min(1).max(255),
  contentType: z.enum(ALLOWED_VIDEO_TYPES),
  fileSize: z.number().int().positive().max(MAX_VIDEO_UPLOAD_SIZE),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  duration: z.number().positive().optional(),
});

export type PresignVideoUpload = z.infer<typeof presignVideoUploadSchema>;

/**
 * Schema for confirming a completed video upload.
 * Called after the client successfully PUTs the video to R2.
 */
export const confirmVideoUploadSchema = z.object({
  projectId: z.guid(),
  key: z.string().min(1),
  filename: z.string().min(1).max(255),
  contentType: z.enum(ALLOWED_VIDEO_TYPES),
  fileSize: z.number().int().positive().max(MAX_VIDEO_UPLOAD_SIZE),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  duration: z.number().positive(),
});

export type ConfirmVideoUpload = z.infer<typeof confirmVideoUploadSchema>;

/**
 * Presigned video upload URL response
 */
export interface PresignVideoUploadResponse {
  uploadUrl: string;
  cdnUrl: string;
  key: string;
  expiresIn: number;
}

/**
 * Confirm video upload response
 */
export interface ConfirmVideoUploadResponse {
  id: string;
  r2Url: string;
  width: number;
  height: number;
  fileSize: number;
  mimeType: string;
  originalFileName: string;
  duration: number;
}
