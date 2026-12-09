import manifest from "../../../../../packages/shared/src/config/public-media-assets.json" with {
  type: "json",
};

// The hosting generator validates this content-addressed URL format for every asset.
export const marketingAssetHashes: Record<string, string> = Object.fromEntries(
  Object.entries(manifest).map(([src, asset]) => [src, asset.sha256.slice(0, 16)]),
);
