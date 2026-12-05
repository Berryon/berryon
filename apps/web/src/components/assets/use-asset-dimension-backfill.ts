import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef } from "react";
import { quietApi, unwrap } from "@/lib/api";
import { getAssetDimensionBackfill } from "@/lib/asset-dimensions";

export interface AssetDimensionBackfillAsset {
  id: string;
  type?: string;
  width?: number | null;
  height?: number | null;
}

export type AssetDimensionBackfill = (
  asset: AssetDimensionBackfillAsset,
  naturalWidth: number,
  naturalHeight: number,
) => void;

/**
 * Fire-and-forget dimension backfill for legacy image assets (matrix AS04).
 *
 * Thumbnail loads call this with the natural image size; the first usable load per asset id sends
 * one silent update and then invalidates the asset queries. Failures never surface to the user or
 * block the list/preview, and each asset is attempted at most once per hook instance.
 */
export function useAssetDimensionBackfill(): AssetDimensionBackfill {
  const queryClient = useQueryClient();
  const seen = useRef(new Set<string>());
  const inFlight = useRef(new Set<string>());
  return useCallback<AssetDimensionBackfill>(
    (asset, naturalWidth, naturalHeight) => {
      if (asset.type !== "image") return;
      const assetId = asset.id;
      if (!assetId || seen.current.has(assetId) || inFlight.current.has(assetId)) return;
      const backfill = getAssetDimensionBackfill(asset, naturalWidth, naturalHeight);
      if (!backfill) return;
      inFlight.current.add(assetId);
      void unwrap(quietApi.api.assets.update.$post({ json: { assetId, ...backfill } }))
        .then(() => queryClient.invalidateQueries({ queryKey: ["assets"] }))
        .catch(() => undefined)
        .finally(() => {
          inFlight.current.delete(assetId);
          seen.current.add(assetId);
        });
    },
    [queryClient],
  );
}
