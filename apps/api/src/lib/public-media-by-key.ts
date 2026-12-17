import { type PublicMediaAsset, publicMediaAssets } from "@repo/shared";

export const publicResources: ReadonlyMap<string, PublicMediaAsset> = new Map(
  Object.values(publicMediaAssets).map((asset) => [new URL(asset.url).pathname.slice(1), asset]),
);
