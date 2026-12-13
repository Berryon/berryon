/**
 * Image pin geometry. Pins live in the upright original image space (0-1, origin top-left).
 * Screen, page and shape-local spaces are converted explicitly so a pin stays on the same
 * source pixel under canvas zoom, pan, shape scale, crop, flip and rotation.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Rect extends Point {
  w: number;
  h: number;
}

export interface CanvasCamera {
  x: number;
  y: number;
  z: number;
}

/** A shape's page transform: translation of its local origin plus rotation in radians. */
export interface ShapePageTransform {
  x: number;
  y: number;
  rotation: number;
}

export interface ImageCrop {
  topLeft: Point;
  bottomRight: Point;
}

export type PinImageRenderMode =
  /** Native canvas image: the crop region is stretched over the shape box. */
  | { kind: "native" }
  /** The whole image is fitted inside the shape box, aligned by fractions of the free space. */
  | { kind: "contain"; alignX: number; alignY: number }
  /** The whole image covers the shape box, centered. */
  | { kind: "cover" };

export interface PinImageLayout {
  /** Shape box size in local units. */
  size: { w: number; h: number };
  /** Where the full natural image is drawn in local units; may extend beyond the box. */
  imageRect: Rect;
  flipX: boolean;
  flipY: boolean;
}

export function screenToPage(screen: Point, camera: CanvasCamera, origin: Point = { x: 0, y: 0 }) {
  return {
    x: (screen.x - origin.x) / camera.z - camera.x,
    y: (screen.y - origin.y) / camera.z - camera.y,
  };
}

export function pageToScreen(page: Point, camera: CanvasCamera, origin: Point = { x: 0, y: 0 }) {
  return {
    x: (page.x + camera.x) * camera.z + origin.x,
    y: (page.y + camera.y) * camera.z + origin.y,
  };
}

export function pageToLocal(page: Point, transform: ShapePageTransform): Point {
  const dx = page.x - transform.x;
  const dy = page.y - transform.y;
  const cos = Math.cos(-transform.rotation);
  const sin = Math.sin(-transform.rotation);
  return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
}

export function localToPage(local: Point, transform: ShapePageTransform): Point {
  const cos = Math.cos(transform.rotation);
  const sin = Math.sin(transform.rotation);
  return {
    x: transform.x + local.x * cos - local.y * sin,
    y: transform.y + local.x * sin + local.y * cos,
  };
}

export function getPinImageLayout(input: {
  size: { w: number; h: number };
  natural: { w: number; h: number };
  crop?: ImageCrop | null;
  flipX?: boolean;
  flipY?: boolean;
  mode: PinImageRenderMode;
}): PinImageLayout {
  const { size, natural, mode } = input;
  const base = { size, flipX: Boolean(input.flipX), flipY: Boolean(input.flipY) };
  if (mode.kind === "native") {
    const crop = input.crop;
    if (!crop) return { ...base, imageRect: { x: 0, y: 0, w: size.w, h: size.h } };
    const cropW = Math.max(1e-6, crop.bottomRight.x - crop.topLeft.x);
    const cropH = Math.max(1e-6, crop.bottomRight.y - crop.topLeft.y);
    const w = size.w / cropW;
    const h = size.h / cropH;
    return { ...base, imageRect: { x: -crop.topLeft.x * w, y: -crop.topLeft.y * h, w, h } };
  }
  const scale =
    mode.kind === "contain"
      ? Math.min(size.w / natural.w, size.h / natural.h)
      : Math.max(size.w / natural.w, size.h / natural.h);
  const w = natural.w * scale;
  const h = natural.h * scale;
  const alignX = mode.kind === "contain" ? mode.alignX : 0.5;
  const alignY = mode.kind === "contain" ? mode.alignY : 0.5;
  return { ...base, imageRect: { x: (size.w - w) * alignX, y: (size.h - h) * alignY, w, h } };
}

/** Apply outer frame flips (`shape.meta.flipX` / `flipY`) over the rendered shape box. */
export function applyPinFrameFlip(
  layout: PinImageLayout,
  frame: { flipX: boolean; flipY: boolean },
): PinImageLayout {
  if (!frame.flipX && !frame.flipY) return layout;
  return {
    ...layout,
    imageRect: {
      ...layout.imageRect,
      x: frame.flipX ? layout.size.w - layout.imageRect.x - layout.imageRect.w : layout.imageRect.x,
      y: frame.flipY ? layout.size.h - layout.imageRect.y - layout.imageRect.h : layout.imageRect.y,
    },
    flipX: frame.flipX ? !layout.flipX : layout.flipX,
    flipY: frame.flipY ? !layout.flipY : layout.flipY,
  };
}

function isWithinBounds({ x, y }: Point, { w, h }: PinImageLayout["size"]) {
  const epsilon = 1e-9;
  return x >= -epsilon && y >= -epsilon && x <= w + epsilon && y <= h + epsilon;
}

/** Normalized source position under a shape-local point, or null outside the visible image. */
export function localToImagePoint(local: Point, layout: PinImageLayout): Point | null {
  const { size, imageRect, flipX, flipY } = layout;
  if (!isWithinBounds(local, size)) return null;

  // tldraw flips the full image inside the translated crop container.
  const x = (local.x - imageRect.x) / imageRect.w;
  const y = (local.y - imageRect.y) / imageRect.h;
  const u = flipX ? 1 - x : x;
  const v = flipY ? 1 - y : y;
  if (!isWithinBounds({ x: u, y: v }, { w: 1, h: 1 })) return null;
  return { x: Math.min(1, Math.max(0, u)), y: Math.min(1, Math.max(0, v)) };
}

/** Shape-local position of a normalized source point, and whether it is currently visible. */
export function imagePointToLocal(point: Point, layout: PinImageLayout) {
  const { size, imageRect, flipX, flipY } = layout;
  const local = {
    x: imageRect.x + (flipX ? 1 - point.x : point.x) * imageRect.w,
    y: imageRect.y + (flipY ? 1 - point.y : point.y) * imageRect.h,
  };
  return { ...local, visible: isWithinBounds(local, size) };
}

/** Full chain used by a canvas click: screen -> page -> shape-local -> original image. */
export function screenToImagePoint(input: {
  screen: Point;
  camera: CanvasCamera;
  origin?: Point;
  transform: ShapePageTransform;
  layout: PinImageLayout;
}) {
  const page = screenToPage(input.screen, input.camera, input.origin);
  return localToImagePoint(pageToLocal(page, input.transform), input.layout);
}

/** Inverse chain used to draw a pin marker on screen. */
export function imagePointToScreen(input: {
  point: Point;
  camera: CanvasCamera;
  origin?: Point;
  transform: ShapePageTransform;
  layout: PinImageLayout;
}) {
  const local = imagePointToLocal(input.point, input.layout);
  const screen = pageToScreen(localToPage(local, input.transform), input.camera, input.origin);
  return { ...screen, visible: local.visible };
}
