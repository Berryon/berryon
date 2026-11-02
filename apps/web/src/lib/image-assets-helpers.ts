import {
  DEFAULT_PLACEHOLDER_BASE_SIZE,
  DEFAULT_VIDEO_PLACEHOLDER_BASE_SIZE,
  getPlaceholderSize,
} from "./placeholder-layout";

// A 1x1 transparent PNG as placeholder
export const PLACEHOLDER_IMAGE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

// Default max dimension for images on canvas (keeps images at reasonable size)
export const DEFAULT_MAX_IMAGE_SIZE = DEFAULT_PLACEHOLDER_BASE_SIZE;

export const getImageDimensions = (url: string): Promise<{ width: number; height: number }> => {
  return new Promise((resolve, reject) => {
    const img = new Image(); // cdn-image-ok: utility to measure image dimensions, not rendered to canvas
    img.crossOrigin = "anonymous";
    img.onload = () => {
      resolve({ width: img.width, height: img.height });
    };
    img.onerror = reject;
    img.src = url;
  });
};

// Check if file is an image
export const isImageFile = (file: File): boolean => {
  return file.type.startsWith("image/");
};

// Calculate placeholder dimensions based on aspect ratio
export const getPlaceholderDimensions = (
  aspectRatio: string,
  baseSize = DEFAULT_MAX_IMAGE_SIZE,
): { width: number; height: number } => {
  const { w, h } = getPlaceholderSize(aspectRatio, "image", baseSize);
  return { width: w, height: h };
};

// Calculate video placeholder dimensions based on aspect ratio
export const getVideoPlaceholderDimensions = (
  aspectRatio: string,
  baseSize = DEFAULT_VIDEO_PLACEHOLDER_BASE_SIZE,
): { width: number; height: number } => {
  const { w, h } = getPlaceholderSize(aspectRatio, "video", baseSize);
  return { width: w, height: h };
};
