import { marketingAssetHashes } from "./marketing-asset-hashes";

export type { PublicMediaAsset as MarketingAsset } from "@repo/shared";
export { publicMediaAssets as marketingAssets } from "@repo/shared";

export function marketingAssetUrl(src: string): string {
  const hash = marketingAssetHashes[src];
  return typeof hash === "string" ? `https://img.berryon.ai/marketing/seo/${hash}${src}` : src;
}

export function marketingAssetSrcSet(srcSet: string): string {
  return srcSet.replace(
    /(^|[\s,])(\/[^\s,]+)/g,
    (_, separator, src) => `${separator}${marketingAssetUrl(src)}`,
  );
}
