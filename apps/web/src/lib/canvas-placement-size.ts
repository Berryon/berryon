export const MAX_PLACED_DIMENSION = 1024;

export interface Dimensions {
  width: number;
  height: number;
}

export function fitPlacedSize(
  { width, height }: Dimensions,
  maxDimension = MAX_PLACED_DIMENSION,
): Dimensions {
  const largest = Math.max(width, height);
  if (largest <= maxDimension) return { width, height };
  const scale = maxDimension / largest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
