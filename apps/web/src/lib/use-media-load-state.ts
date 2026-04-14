import type { ImageMeta } from "@/lib/image-assets";
import { useCallback, useEffect, useState } from "react";
import { type TLAssetId, type TLShapeId, useImageOrVideoAsset } from "tldraw";

interface UseMediaLoadStateOptions {
  shapeId: TLShapeId;
  assetId: TLAssetId | null;
  width: number;
  source: ImageMeta["source"] | undefined;
}

interface MediaLoadState {
  // URL from tldraw (may not be loaded yet)
  url: string | null;
  // URL that has finished loading
  loadedUrl: string | null;
  // Whether to show placeholder UI
  showPlaceholder: boolean;
  // Callback for image/video onLoad
  onLoad: () => void;
}

/**
 * Unified hook for tracking media (image/video) loading state.
 *
 * Wraps tldraw's useImageOrVideoAsset and adds load completion tracking.
 * This prevents the "green flash" issue where an img element is rendered
 * before the image data is actually decoded and painted.
 *
 * Usage:
 * - showPlaceholder: true until the media is fully loaded
 * - onLoad: pass to img onLoad or call after video poster extraction
 */
export function useMediaLoadState(options: UseMediaLoadStateOptions): MediaLoadState {
  const { shapeId, assetId, width, source } = options;

  const { url } = useImageOrVideoAsset({
    shapeId,
    assetId,
    width,
  });

  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  // Reset loaded state when URL changes
  useEffect(() => {
    if (url && url !== loadedUrl) {
      setLoadedUrl(null);
    }
  }, [url, loadedUrl]);

  const onLoad = useCallback(() => {
    if (url) {
      setLoadedUrl(url);
    }
  }, [url]);

  // Show placeholder when:
  // 1. source is draft or generating (explicit placeholder states)
  // 2. URL hasn't been resolved yet
  // 3. URL resolved but image hasn't finished loading
  const showPlaceholder =
    source === "draft" || source === "generating" || !url || !loadedUrl;

  return {
    url: url ?? null,
    loadedUrl,
    showPlaceholder,
    onLoad,
  };
}
