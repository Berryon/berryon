import { publicMediaAssets as marketingAssets } from "@repo/shared";

export type { PublicMediaAsset as MarketingAsset } from "@repo/shared";
export { marketingAssets };

export function marketingAssetUrl(src: string): string {
  return marketingAssets[src]?.url ?? src;
}

export function marketingAssetSrcSet(srcSet: string): string {
  return srcSet.replace(
    /(^|[\s,])(\/[^\s,]+)/g,
    (_, separator, src) => `${separator}${marketingAssetUrl(src)}`,
  );
}
