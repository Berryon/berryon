type ImageFit = "crop" | "scale-down" | "contain";
type ImageGravity = "auto" | "center";
type VideoFit = "contain" | "cover" | "scale-down";

export interface CdnImageTransformPreset {
  width: number;
  height?: number;
  fit: ImageFit;
  gravity?: ImageGravity;
  quality: number;
}

export interface CdnVideoPosterPreset {
  width: number;
  height: number;
  fit: VideoFit;
  time: string;
}

export const CDN_IMAGE_TRANSFORM_PRESETS = {
  tiny: { width: 96, height: 96, fit: "crop", gravity: "auto", quality: 78 },
  thumb: { width: 160, height: 160, fit: "crop", gravity: "auto", quality: 80 },
  small: { width: 320, height: 320, fit: "crop", gravity: "auto", quality: 82 },
  assetCard: { width: 640, height: 640, fit: "crop", gravity: "auto", quality: 82 },
  projectCard: { width: 960, height: 600, fit: "crop", gravity: "auto", quality: 82 },
  previewThumb: { width: 200, fit: "scale-down", quality: 82 },
  previewCard: { width: 640, fit: "scale-down", quality: 82 },
  preview: { width: 1280, fit: "scale-down", quality: 85 },
} as const satisfies Record<string, CdnImageTransformPreset>;

export const CDN_VIDEO_POSTER_PRESETS = {
  tiny: { width: 96, height: 96, fit: "cover", time: "1s" },
  thumb: { width: 160, height: 160, fit: "cover", time: "1s" },
  small: { width: 320, height: 320, fit: "cover", time: "1s" },
  assetCard: { width: 640, height: 640, fit: "cover", time: "1s" },
} as const satisfies Record<string, CdnVideoPosterPreset>;

export type CdnImageTransformPresetName = keyof typeof CDN_IMAGE_TRANSFORM_PRESETS;
export type CdnVideoPosterPresetName = keyof typeof CDN_VIDEO_POSTER_PRESETS;

interface TransformOptions {
  enabled?: boolean;
  cdnDomain?: string;
}

interface BuildImageOptions extends TransformOptions {
  preset: CdnImageTransformPresetName;
}

interface BuildVideoPosterOptions extends TransformOptions {
  preset: CdnVideoPosterPresetName;
}

// Berryon serves user media from more than one R2 custom domain: uploads and published work
// live on the img host, Workflow results live on the media host, and `.art` stays valid for
// stored legacy URLs. All of them are the same zone, so the same transformations apply.
const DEFAULT_MEDIA_CDN_DOMAINS = [
  "img.berryon.ai",
  "media.berryon.ai",
  "img.berryon.art",
  "media.berryon.art",
] as const;

function getConfiguredCdnDomain(): string | undefined {
  const env = import.meta.env as Record<string, string | undefined> | undefined;
  const configured = env?.VITE_R2_CDN_DOMAIN?.trim();
  return configured && configured.length > 0 ? configured : undefined;
}

/** Hosts that may be transformed; an explicit `cdnDomain` option still narrows to one host. */
export function getMediaCdnDomains(options: TransformOptions = {}): readonly string[] {
  if (options.cdnDomain) return [options.cdnDomain];
  const configured = getConfiguredCdnDomain();
  if (!configured) return DEFAULT_MEDIA_CDN_DOMAINS;
  return [configured, ...DEFAULT_MEDIA_CDN_DOMAINS.filter((domain) => domain !== configured)];
}

function parseHttpUrl(src: string): URL | null {
  try {
    const url = new URL(src);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url;
  } catch {
    return null;
  }
}

function hasSvgExtension(pathname: string): boolean {
  return pathname.toLowerCase().endsWith(".svg");
}

function hasSupportedVideoExtension(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  return (
    lower.endsWith(".mp4") ||
    lower.endsWith(".webm") ||
    lower.endsWith(".mov") ||
    lower.endsWith(".m4v")
  );
}

export function isSupportedVideoUrl(src: string): boolean {
  const url = parseHttpUrl(src);
  if (!url) return false;
  return hasSupportedVideoExtension(url.pathname);
}

export function isTransformableCdnUrl(src: string, options: TransformOptions = {}): boolean {
  if (options.enabled === false) return false;

  const url = parseHttpUrl(src);
  if (!url) return false;

  return getMediaCdnDomains(options).includes(url.hostname);
}

function buildOptionsString(options: Record<string, string | number | undefined>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined) continue;
    parts.push(`${key}=${value}`);
  }
  return parts.join(",");
}

export function buildCdnImageUrl(src: string, options: BuildImageOptions): string {
  if (!isTransformableCdnUrl(src, options)) return src;

  const url = parseHttpUrl(src);
  if (!url || hasSvgExtension(url.pathname)) return src;
  if (hasSupportedVideoExtension(url.pathname)) return src;

  const preset: CdnImageTransformPreset = CDN_IMAGE_TRANSFORM_PRESETS[options.preset];
  const optionString = buildOptionsString({
    width: preset.width,
    height: preset.height,
    fit: preset.fit,
    gravity: preset.gravity,
    format: "auto",
    quality: preset.quality,
    metadata: "none",
    onerror: "redirect",
  });

  const sourcePath = `${url.pathname}${url.search}`;
  return `${url.origin}/cdn-cgi/image/${optionString}${sourcePath}`;
}

export function buildCdnVideoPosterUrl(src: string, options: BuildVideoPosterOptions): string {
  if (!isTransformableCdnUrl(src, options)) return src;

  const url = parseHttpUrl(src);
  if (!url) return src;
  if (!hasSupportedVideoExtension(url.pathname)) return src;

  const preset: CdnVideoPosterPreset = CDN_VIDEO_POSTER_PRESETS[options.preset];
  const optionString = buildOptionsString({
    mode: "frame",
    time: preset.time,
    width: preset.width,
    height: preset.height,
    fit: preset.fit,
    format: "jpg",
  });

  return `${url.origin}/cdn-cgi/media/${optionString}/${url.href}`;
}
