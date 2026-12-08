export interface ImageAdjustments {
  brightness: number;
  contrast: number;
  saturation: number;
  temperature: number;
  blur: number;
}

export const DEFAULT_IMAGE_ADJUSTMENTS: Readonly<ImageAdjustments> = Object.freeze({
  brightness: 100,
  contrast: 100,
  saturation: 100,
  temperature: 0,
  blur: 0,
});

export function parseImageAdjustments(raw: unknown): ImageAdjustments {
  const values = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  function read(key: keyof ImageAdjustments, min: number, max: number) {
    const value = values[key];
    return typeof value === "number" && Number.isFinite(value)
      ? Math.max(min, Math.min(max, value))
      : DEFAULT_IMAGE_ADJUSTMENTS[key];
  }
  return {
    brightness: read("brightness", 50, 150),
    contrast: read("contrast", 50, 150),
    saturation: read("saturation", 50, 150),
    temperature: read("temperature", -50, 50),
    blur: read("blur", 0, 20),
  };
}

export function isDefaultImageAdjustments(adj: ImageAdjustments): boolean {
  return (Object.keys(DEFAULT_IMAGE_ADJUSTMENTS) as (keyof ImageAdjustments)[]).every(
    (key) => adj[key] === DEFAULT_IMAGE_ADJUSTMENTS[key],
  );
}

export function buildImageAdjustmentFilterCss(adj: ImageAdjustments): string {
  const filters: string[] = [];
  if (adj.brightness !== 100) filters.push(`brightness(${adj.brightness}%)`);
  if (adj.contrast !== 100) filters.push(`contrast(${adj.contrast}%)`);
  if (adj.saturation !== 100) filters.push(`saturate(${adj.saturation}%)`);
  if (adj.temperature !== 0) {
    filters.push(`sepia(${Math.abs(adj.temperature)}%)`);
    if (adj.temperature < 0) filters.push(`hue-rotate(${-adj.temperature * 3.4}deg)`);
  }
  if (adj.blur) filters.push(`blur(${adj.blur}px)`);
  return filters.join(" ") || "none";
}

export function readImageFlipState(meta: Record<string, unknown> | undefined) {
  return { flipX: meta?.flipX === true, flipY: meta?.flipY === true };
}

export function buildImageTransformCss({
  flipX,
  flipY,
}: {
  flipX: boolean;
  flipY: boolean;
}): string | undefined {
  return flipX || flipY ? `scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})` : undefined;
}
