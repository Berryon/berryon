/**
 * Storage limits and presign rate limits for canvas + asset library.
 * Asset-library per-file caps live in asset.ts; image/video per-file
 * caps live in ai-image.ts / ai-video.ts (already in place).
 */

export const CANVAS_STORAGE_LIMITS = {
  free: 5 * 1024 * 1024 * 1024, // 5 GB
  pro: 50 * 1024 * 1024 * 1024, // 50 GB (future Pro tier)
} as const;

export type CanvasStorageTier = keyof typeof CANVAS_STORAGE_LIMITS;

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
 * Shape returned from the storage usage endpoint after canvas counters
 * are added.
 */
export interface CanvasStorageUsage {
  canvasUploadBytes: number;
  canvasUploadCount: number;
  canvasLimitBytes: number;
}
