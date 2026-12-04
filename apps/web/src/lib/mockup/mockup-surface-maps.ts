import type { MockupSurfaceResponse } from "@repo/shared";
import { api } from "@/lib/api";
import { loadCdnImage } from "@/lib/cdn-image";

export interface PreparedMockupSurface {
  baseImage: HTMLImageElement;
  naturalWidth: number;
  naturalHeight: number;
  depthCanvas: HTMLCanvasElement;
  shadeCanvas: HTMLCanvasElement;
  foregroundCanvas: HTMLCanvasElement;
  mode: "ai-depth" | "client-fallback";
}

const surfaceCache = new Map<string, PreparedMockupSurface>();
const inflightSurfaces = new Map<string, Promise<PreparedMockupSurface>>();

const MAP_MAX_EDGE = 384;

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = loadCdnImage(src);
    if (img.complete && img.naturalWidth > 0) {
      resolve(img);
      return;
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load mockup image"));
  });
}

function drawDataUrlToCanvas(
  dataUrl: string,
  targetW: number,
  targetH: number,
): Promise<HTMLCanvasElement> {
  return loadImageElement(dataUrl).then((img) => {
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.drawImage(img, 0, 0, targetW, targetH);
    return canvas;
  });
}

function boxBlurGrayscale(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);
  const diam = radius * 2 + 1;

  // Horizontal pass
  for (let y = 0; y < h; y += 1) {
    const row = y * w;
    let sum = 0;
    for (let dx = -radius; dx <= radius; dx += 1) {
      const cx = Math.min(w - 1, Math.max(0, dx));
      sum += src[row + cx];
    }
    for (let x = 0; x < w; x += 1) {
      tmp[row + x] = sum / diam;
      const outX = Math.max(0, x - radius);
      const inX = Math.min(w - 1, x + radius + 1);
      sum += src[row + inX] - src[row + outX];
    }
  }

  // Vertical pass
  for (let x = 0; x < w; x += 1) {
    let sum = 0;
    for (let dy = -radius; dy <= radius; dy += 1) {
      const cy = Math.min(h - 1, Math.max(0, dy));
      sum += tmp[cy * w + x];
    }
    for (let y = 0; y < h; y += 1) {
      dst[y * w + x] = sum / diam;
      const outY = Math.max(0, y - radius);
      const inY = Math.min(h - 1, y + radius + 1);
      sum += tmp[inY * w + x] - tmp[outY * w + x];
    }
  }

  return dst;
}

/**
 * Computes shade/illumination map (R = normalized local shading, G = specular glint)
 * plus client-side relief depth & foreground fallback maps directly from the photo.
 */
export function buildClientSurfaceMaps(baseImage: HTMLImageElement): {
  shadeCanvas: HTMLCanvasElement;
  fallbackDepthCanvas: HTMLCanvasElement;
  fallbackForegroundCanvas: HTMLCanvasElement;
  mapW: number;
  mapH: number;
} {
  const scale = Math.min(
    1,
    MAP_MAX_EDGE / Math.max(baseImage.naturalWidth, baseImage.naturalHeight),
  );
  const mapW = Math.max(32, Math.round(baseImage.naturalWidth * scale));
  const mapH = Math.max(32, Math.round(baseImage.naturalHeight * scale));

  const workCanvas = document.createElement("canvas");
  workCanvas.width = mapW;
  workCanvas.height = mapH;
  const workCtx = workCanvas.getContext("2d", { willReadFrequently: true });
  if (!workCtx) {
    return {
      shadeCanvas: workCanvas,
      fallbackDepthCanvas: workCanvas,
      fallbackForegroundCanvas: workCanvas,
      mapW,
      mapH,
    };
  }
  workCtx.drawImage(baseImage, 0, 0, mapW, mapH);
  const { data } = workCtx.getImageData(0, 0, mapW, mapH);
  const total = mapW * mapH;

  // 1. Linearized luminance
  const lum = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    const o = i * 4;
    lum[i] = (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]) / 255;
  }

  // Multi-scale blur for illumination & fold extraction
  const midBlur = boxBlurGrayscale(
    lum,
    mapW,
    mapH,
    Math.max(3, Math.round(Math.min(mapW, mapH) * 0.025)),
  );
  const wideBlur = boxBlurGrayscale(
    lum,
    mapW,
    mapH,
    Math.max(8, Math.round(Math.min(mapW, mapH) * 0.09)),
  );

  // 2. Shade canvas: R = local shading factor around 0.5..1.5 encoded into [0..1] (0.5 = neutral 1.0),
  //    G = specular highlight energy [0..1], B = raw luminance [0..1]
  const shadeCanvas = document.createElement("canvas");
  shadeCanvas.width = mapW;
  shadeCanvas.height = mapH;
  const shadeCtx = shadeCanvas.getContext("2d")!;
  const shadeImg = shadeCtx.createImageData(mapW, mapH);

  // 3. Fallback relief/depth canvas: combines smooth luminance curvature + subtle center dome
  const fallbackDepthCanvas = document.createElement("canvas");
  fallbackDepthCanvas.width = mapW;
  fallbackDepthCanvas.height = mapH;
  const depthCtx = fallbackDepthCanvas.getContext("2d")!;
  const depthImg = depthCtx.createImageData(mapW, mapH);

  for (let y = 0; y < mapH; y += 1) {
    const ny = (y / (mapH - 1)) * 2 - 1;
    for (let x = 0; x < mapW; x += 1) {
      const i = y * mapW + x;
      const o = i * 4;
      const l = lum[i];
      const localAvg = Math.max(0.08, wideBlur[i]);
      // Preserve both fine folds (l / localAvg) and global shadow falloff (l)
      const relShade = Math.min(
        1.85,
        Math.max(0.2, (l / localAvg) * 0.72 + (0.45 + l * 0.75) * 0.28),
      );
      const encodedShade = Math.min(255, Math.max(0, Math.round((relShade / 2) * 255)));
      // Specular glint where brightness spikes above local neighborhood
      const spec = Math.min(
        1,
        Math.max(0, (l - 0.72) * 2.4 + Math.max(0, l - localAvg - 0.12) * 2.0),
      );

      shadeImg.data[o] = encodedShade;
      shadeImg.data[o + 1] = Math.round(spec * 255);
      shadeImg.data[o + 2] = Math.round(l * 255);
      shadeImg.data[o + 3] = 255;

      // Smooth height estimate from medium-blurred luminance + gentle radial perspective curvature
      const nx = (x / (mapW - 1)) * 2 - 1;
      const radial = Math.max(0, 1 - (nx * nx + ny * ny) * 0.25);
      const relief = Math.min(1, Math.max(0, midBlur[i] * 0.75 + radial * 0.25));
      const dByte = Math.round(relief * 255);
      depthImg.data[o] = dByte;
      depthImg.data[o + 1] = dByte;
      depthImg.data[o + 2] = dByte;
      depthImg.data[o + 3] = 255;
    }
  }
  shadeCtx.putImageData(shadeImg, 0, 0);
  depthCtx.putImageData(depthImg, 0, 0);

  // 4. Fallback foreground mask: detect uniform studio background by sampling the 4 corners.
  const fallbackForegroundCanvas = document.createElement("canvas");
  fallbackForegroundCanvas.width = mapW;
  fallbackForegroundCanvas.height = mapH;
  const fgCtx = fallbackForegroundCanvas.getContext("2d")!;
  const fgImg = fgCtx.createImageData(mapW, mapH);

  const cornerCoords = [
    [2, 2],
    [mapW - 3, 2],
    [2, mapH - 3],
    [mapW - 3, mapH - 3],
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [cx, cy] of cornerCoords) {
    const o = (cy * mapW + cx) * 4;
    bgR += data[o];
    bgG += data[o + 1];
    bgB += data[o + 2];
  }
  bgR /= 4;
  bgG /= 4;
  bgB /= 4;

  // Check if corners are mutually consistent (studio/solid backdrop). If not, keep full foreground!
  let maxCornerSpread = 0;
  for (const [cx, cy] of cornerCoords) {
    const o = (cy * mapW + cx) * 4;
    const dist = Math.hypot(data[o] - bgR, data[o + 1] - bgG, data[o + 2] - bgB);
    maxCornerSpread = Math.max(maxCornerSpread, dist);
  }
  const hasUniformBackdrop = maxCornerSpread < 42;

  const rawMask = new Float32Array(total);
  if (hasUniformBackdrop) {
    for (let i = 0; i < total; i += 1) {
      const o = i * 4;
      const alpha = data[o + 3] / 255;
      if (alpha < 0.1) {
        rawMask[i] = 0;
        continue;
      }
      const dist = Math.hypot(data[o] - bgR, data[o + 1] - bgG, data[o + 2] - bgB);
      // Smooth step around threshold 26..58
      rawMask[i] = Math.min(1, Math.max(0, (dist - 24) / 34)) * alpha;
    }
  } else {
    for (let i = 0; i < total; i += 1) {
      rawMask[i] = data[i * 4 + 3] / 255;
    }
  }
  const smoothMask = boxBlurGrayscale(rawMask, mapW, mapH, 2);
  for (let i = 0; i < total; i += 1) {
    const o = i * 4;
    const v = Math.round(Math.min(1, Math.max(0, smoothMask[i])) * 255);
    fgImg.data[o] = v;
    fgImg.data[o + 1] = v;
    fgImg.data[o + 2] = v;
    fgImg.data[o + 3] = 255;
  }
  fgCtx.putImageData(fgImg, 0, 0);

  return { shadeCanvas, fallbackDepthCanvas, fallbackForegroundCanvas, mapW, mapH };
}

export function getCachedMockupSurface(imageUrl: string): PreparedMockupSurface | null {
  return surfaceCache.get(imageUrl) ?? null;
}

export async function prepareMockupSurface(input: {
  projectId: string | null;
  imageUrl: string;
}): Promise<PreparedMockupSurface> {
  const existing = surfaceCache.get(input.imageUrl);
  if (existing) return existing;

  const pending = inflightSurfaces.get(input.imageUrl);
  if (pending) return pending;

  const work = (async (): Promise<PreparedMockupSurface> => {
    const baseImagePromise = loadImageElement(input.imageUrl);

    let serverMaps: MockupSurfaceResponse | null = null;
    if (input.projectId && input.imageUrl.startsWith("https://")) {
      try {
        const response = await api.api["ai-images"]["mockup-surface"].$post({
          json: { projectId: input.projectId, imageUrl: input.imageUrl },
        });
        if (response.ok) {
          const body = (await response.json()) as {
            success?: boolean;
            data?: MockupSurfaceResponse;
          };
          if (body.success && body.data) serverMaps = body.data;
        }
      } catch {
        // Fallback to instant client-side maps without disrupting the user.
      }
    }

    const baseImage = await baseImagePromise;
    const clientMaps = buildClientSurfaceMaps(baseImage);

    const depthCanvas = serverMaps?.depthMapDataUrl
      ? await drawDataUrlToCanvas(
          serverMaps.depthMapDataUrl,
          clientMaps.mapW,
          clientMaps.mapH,
        ).catch(() => clientMaps.fallbackDepthCanvas)
      : clientMaps.fallbackDepthCanvas;

    const foregroundCanvas = serverMaps?.foregroundAlphaDataUrl
      ? await drawDataUrlToCanvas(
          serverMaps.foregroundAlphaDataUrl,
          clientMaps.mapW,
          clientMaps.mapH,
        ).catch(() => clientMaps.fallbackForegroundCanvas)
      : clientMaps.fallbackForegroundCanvas;

    const prepared: PreparedMockupSurface = {
      baseImage,
      naturalWidth: baseImage.naturalWidth,
      naturalHeight: baseImage.naturalHeight,
      depthCanvas,
      shadeCanvas: clientMaps.shadeCanvas,
      foregroundCanvas,
      mode: serverMaps?.mode === "ai-depth" ? "ai-depth" : "client-fallback",
    };

    if (surfaceCache.size >= 24) {
      const oldest = surfaceCache.keys().next().value;
      if (oldest) surfaceCache.delete(oldest);
    }
    surfaceCache.set(input.imageUrl, prepared);
    return prepared;
  })();

  inflightSurfaces.set(input.imageUrl, work);
  try {
    return await work;
  } finally {
    inflightSurfaces.delete(input.imageUrl);
  }
}
