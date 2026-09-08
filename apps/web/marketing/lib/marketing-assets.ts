import manifest from "../data/asset-manifest.json";

export type MarketingAsset = {
  url: string;
  sha256: string;
  bytes: number;
  contentType: string;
  width?: number;
  height?: number;
};

export const marketingAssets: Record<string, MarketingAsset> = manifest;

export function marketingAssetUrl(src: string): string {
  return marketingAssets[src]?.url ?? src;
}

export function marketingAssetSrcSet(srcSet: string): string {
  return srcSet.replace(
    /(^|[\s,])(\/[^\s,]+)/g,
    (_, separator, src) => `${separator}${marketingAssetUrl(src)}`,
  );
}
