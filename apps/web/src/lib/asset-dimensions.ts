const MAX_ASSET_DIMENSION = 100_000;

/**
 * Legacy asset rows may miss their pixel dimensions. This decides whether a loaded thumbnail can
 * backfill them: only when at least one side is missing and the natural size is a usable positive
 * integer within the API schema limit.
 */
export function getAssetDimensionBackfill(
  asset: { width?: number | null; height?: number | null },
  naturalWidth: number,
  naturalHeight: number,
): { width: number; height: number } | null {
  const hasWidth = asset.width !== undefined && asset.width !== null;
  const hasHeight = asset.height !== undefined && asset.height !== null;
  if (hasWidth && hasHeight) return null;
  if (!isUsableDimension(naturalWidth) || !isUsableDimension(naturalHeight)) return null;
  return { width: naturalWidth, height: naturalHeight };
}

function isUsableDimension(value: number): boolean {
  return (
    Number.isFinite(value) && Number.isInteger(value) && value > 0 && value <= MAX_ASSET_DIMENSION
  );
}
