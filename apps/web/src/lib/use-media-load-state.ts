import type { ImageMeta } from "@/lib/image-assets";
import { useCallback, useEffect, useRef, useState } from "react";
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
  // Whether to show placeholder UI
  showPlaceholder: boolean;
  // Callback for image/video onLoad
  onLoad: () => void;
  // Ref to attach to img element for checking complete status
  imgRef: React.RefObject<HTMLImageElement>;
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
 * - imgRef: attach to img element to check if already loaded from cache
 */
export function useMediaLoadState(options: UseMediaLoadStateOptions): MediaLoadState {
  const { shapeId, assetId, width, source } = options;

  const { url } = useImageOrVideoAsset({
    shapeId,
    assetId,
    width,
  });

  const [isLoaded, setIsLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const currentUrlRef = useRef<string | null>(null);

  // Reset loaded state when URL changes
  useEffect(() => {
    if (url !== currentUrlRef.current) {
      currentUrlRef.current = url ?? null;
      setIsLoaded(false);
    }
  }, [url]);

  // Check if image is already loaded from cache (complete property)
  useEffect(() => {
    if (url && imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setIsLoaded(true);
    }
  }, [url]);

  const onLoad = useCallback(() => {
    setIsLoaded(true);
  }, []);

  // Show placeholder when:
  // 1. source is draft or generating (explicit placeholder states)
  // 2. URL hasn't been resolved yet
  // 3. URL resolved but image hasn't finished loading
  const showPlaceholder =
    source === "draft" ||
    source === "generating" ||
    source === "decomposing" ||
    !url ||
    !isLoaded;

  return {
    url: url ?? null,
    showPlaceholder,
    onLoad,
    imgRef,
  };
}
