export type PreviewSize = { width: number; height: number };
export type PreviewView = { scale: number; x: number; y: number };

export const MAX_PREVIEW_SCALE = 8;

export function getPreviewFitScale(image: PreviewSize, viewport: PreviewSize): number {
  if (Math.min(image.width, image.height, viewport.width, viewport.height) <= 0) return 1;
  return Math.min(1, viewport.width / image.width, viewport.height / image.height);
}

export function clampPreviewView(
  view: PreviewView,
  image: PreviewSize,
  viewport: PreviewSize,
): PreviewView {
  const scale = Math.max(
    getPreviewFitScale(image, viewport),
    Math.min(MAX_PREVIEW_SCALE, view.scale),
  );
  const maxX = Math.max(0, (image.width * scale - viewport.width) / 2);
  const maxY = Math.max(0, (image.height * scale - viewport.height) / 2);
  return {
    scale,
    x: Math.max(-maxX, Math.min(maxX, view.x)),
    y: Math.max(-maxY, Math.min(maxY, view.y)),
  };
}

export function zoomPreviewAt(
  view: PreviewView,
  scale: number,
  anchor: { x: number; y: number },
  image: PreviewSize,
  viewport: PreviewSize,
): PreviewView {
  const nextScale = Math.max(
    getPreviewFitScale(image, viewport),
    Math.min(MAX_PREVIEW_SCALE, scale),
  );
  const ratio = nextScale / view.scale;
  return clampPreviewView(
    {
      scale: nextScale,
      x: anchor.x - (anchor.x - view.x) * ratio,
      y: anchor.y - (anchor.y - view.y) * ratio,
    },
    image,
    viewport,
  );
}
