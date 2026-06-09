/**
 * Presign rate limits and workspace storage usage contracts.
 * Asset-library per-file caps live in asset.ts; image/video per-file
 * caps live in ai-image.ts / ai-video.ts (already in place).
 * Workspace storage limits live in config/membership.ts.
 */

/**
 * Sliding-window rate limit applied to /api/ai-images/presign and
 * /api/ai-videos/presign per user. All three windows must pass — the
 * second window catches microsecond-level burst loops the minute
 * window can't react to in time.
 */
export const PRESIGN_RATE_LIMIT = {
  perHour: 120,
  perMinute: 40,
  perSecond: 5,
} as const;

/**
 * Shape returned from the storage usage endpoint.
 */
export interface WorkspaceStorageUsage {
  totalBytes: number;
  imageCount: number;
  videoCount: number;
  promptCount: number;
  canvasUploadBytes: number;
  canvasUploadCount: number;
  workspaceStorageBytes: number;
  workspaceStorageLimitBytes: number;
}
