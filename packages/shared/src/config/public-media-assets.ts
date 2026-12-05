import manifest from "./public-media-assets.json";

export type PublicMediaAsset = {
  url: string;
  sha256: string;
  bytes: number;
  contentType: string;
  width?: number;
  height?: number;
};

// Published official resources, shared by every account. Maintained by the asset publisher.
export const publicMediaAssets: Record<string, PublicMediaAsset> = manifest;
