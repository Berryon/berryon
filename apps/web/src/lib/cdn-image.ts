import { marketingAssetUrl } from "../../marketing/lib/marketing-assets";

// Imperative counterpart to <CdnImage>. Use when loading an image outside React
// (measuring dimensions, drawing to canvas, etc.) and the src may be a CDN URL.
export function loadCdnImage(src: string): HTMLImageElement {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.referrerPolicy = "strict-origin-when-cross-origin";
  img.src = marketingAssetUrl(src);
  return img;
}
