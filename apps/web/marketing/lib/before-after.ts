export type ComparisonSettings = {
  layout: "horizontal" | "vertical";
  ratio: "square" | "landscape" | "portrait";
  fit: "contain" | "cover";
  showLabels: boolean;
  labels: [string, string];
};

type Rect = { x: number; y: number; width: number; height: number };

export function getComparisonLayout(settings: ComparisonSettings) {
  const ratio = { square: 1, landscape: 4 / 3, portrait: 3 / 4 }[settings.ratio];
  const labelHeight = settings.showLabels ? 0.09 : 0;
  const gap = 0.016;
  const cellHeight = 1 / ratio + labelHeight;
  const horizontal = settings.layout === "horizontal";
  const width = horizontal ? 2 + gap : 1;
  const height = horizontal ? cellHeight : 2 * cellHeight + gap;
  const scale = 2400 / Math.max(width, height);
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
    labelHeight: labelHeight * scale,
    frames: [0, 1].map((index) => ({
      x: horizontal ? index * (1 + gap) * scale : 0,
      y: horizontal ? 0 : index * (cellHeight + gap) * scale,
      width: scale,
      height: scale / ratio,
    })),
  };
}

export function getFittedImageRect(
  width: number,
  height: number,
  frame: Rect,
  fit: ComparisonSettings["fit"],
): Rect {
  if (
    ![width, height, frame.width, frame.height].every(
      (value) => Number.isFinite(value) && value > 0,
    )
  ) {
    throw new Error("INVALID_IMAGE_DIMENSIONS");
  }
  const ratios = [frame.width / width, frame.height / height];
  const scale = fit === "cover" ? Math.max(...ratios) : Math.min(...ratios);
  const fittedWidth = width * scale;
  const fittedHeight = height * scale;
  return {
    x: frame.x + (frame.width - fittedWidth) / 2,
    y: frame.y + (frame.height - fittedHeight) / 2,
    width: fittedWidth,
    height: fittedHeight,
  };
}

export function drawComparison(
  canvas: HTMLCanvasElement,
  images: [HTMLImageElement, HTMLImageElement],
  settings: ComparisonSettings,
) {
  const layout = getComparisonLayout(settings);
  canvas.width = layout.width;
  canvas.height = layout.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("CANVAS_CONTEXT_UNAVAILABLE");
  // Both formats use the same white backing, including transparent input pixels.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = "high";
  layout.frames.forEach((frame, index) => {
    const image = images[index];
    const rect = getFittedImageRect(image.naturalWidth, image.naturalHeight, frame, settings.fit);
    context.save();
    context.beginPath();
    context.rect(frame.x, frame.y, frame.width, frame.height);
    context.clip();
    context.drawImage(image, rect.x, rect.y, rect.width, rect.height);
    context.restore();
    if (settings.showLabels) {
      context.fillStyle = "#171717";
      context.font = `500 ${layout.labelHeight * 0.38}px system-ui, sans-serif`;
      context.textBaseline = "middle";
      context.textAlign = "center";
      context.fillText(
        settings.labels[index].trim(),
        frame.x + frame.width / 2,
        frame.y + frame.height + layout.labelHeight / 2,
        frame.width * 0.9,
      );
    }
  });
}
