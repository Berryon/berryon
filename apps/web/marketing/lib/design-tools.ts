export type DesignToolKind = "ascii" | "dither" | "swiss" | "brutalist";
export type DesignToolRatio = "4:5" | "1:1" | "9:16";
export type DesignToolOptions = {
  kind: DesignToolKind;
  density: number;
  palette: "ink" | "amber" | "terminal";
  ditherMode: "ordered" | "floyd-steinberg";
  ratio: DesignToolRatio;
  title: string;
  subtitle: string;
  detail: string;
};
export type DesignToolRenderResult = { canvas: HTMLCanvasElement; text?: string };

export const designToolDefaults: Record<DesignToolKind, DesignToolOptions> = {
  ascii: {
    kind: "ascii",
    density: 68,
    palette: "ink",
    ditherMode: "ordered",
    ratio: "4:5",
    title: "",
    subtitle: "",
    detail: "",
  },
  dither: {
    kind: "dither",
    density: 68,
    palette: "ink",
    ditherMode: "ordered",
    ratio: "4:5",
    title: "",
    subtitle: "",
    detail: "",
  },
  swiss: {
    kind: "swiss",
    density: 68,
    palette: "ink",
    ditherMode: "ordered",
    ratio: "4:5",
    title: "FORM & SPACE",
    subtitle: "A study in visual rhythm",
    detail: "DESIGN / 2026",
  },
  brutalist: {
    kind: "brutalist",
    density: 68,
    palette: "ink",
    ditherMode: "ordered",
    ratio: "4:5",
    title: "MAKE / NOISE",
    subtitle: "An experiment in raw form",
    detail: "EDITION 001  •  2026",
  },
};

const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const ASCII_RAMP = "@%#*+=-:. ";

export function ditherLuminance(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  mode: DesignToolOptions["ditherMode"],
): Uint8ClampedArray {
  const lum = new Float32Array(width * height);
  for (let i = 0; i < lum.length; i++) {
    const p = i * 4;
    const alpha = data[p + 3] / 255;
    lum[i] =
      (0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2]) * alpha + 255 * (1 - alpha);
  }
  const out = new Uint8ClampedArray(lum.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (mode === "ordered") {
        out[i] = lum[i] > (BAYER_4[(y % 4) * 4 + (x % 4)] + 0.5) * 16 ? 255 : 0;
        continue;
      }
      const value = lum[i] >= 128 ? 255 : 0;
      out[i] = value;
      const error = lum[i] - value;
      if (x + 1 < width) lum[i + 1] += (error * 7) / 16;
      if (y + 1 < height) {
        if (x > 0) lum[i + width - 1] += (error * 3) / 16;
        lum[i + width] += (error * 5) / 16;
        if (x + 1 < width) lum[i + width + 1] += error / 16;
      }
    }
  }
  return out;
}

export function wrapCanvasText(
  text: string,
  maxWidth: number,
  measure: (text: string) => number,
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";
    for (const char of Array.from(paragraph)) {
      if (measure(line + char) > maxWidth && line) {
        lines.push(line.trimEnd());
        line = char === " " ? "" : char;
      } else {
        line += char;
      }
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

function canvas(width: number, height: number) {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  const context = element.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("CANVAS_CONTEXT_UNAVAILABLE");
  return { element, context };
}

function imageSize(image: HTMLImageElement) {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!width || !height) throw new Error("IMAGE_LOAD_FAILED");
  return { width, height };
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const source = imageSize(image);
  const scale = Math.max(width / source.width, height / source.height);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  ctx.drawImage(
    image,
    (source.width - cropWidth) / 2,
    (source.height - cropHeight) / 2,
    cropWidth,
    cropHeight,
    x,
    y,
    width,
    height,
  );
}

function drawTextBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  maxHeight: number,
  initialSize: number,
  minSize: number,
  weight: number,
  color: string,
): number {
  const content = text.trim();
  if (!content) return y;
  for (let size = initialSize; size >= minSize; size -= 2) {
    ctx.font = `${weight} ${size}px system-ui, -apple-system, sans-serif`;
    const lines = wrapCanvasText(content, width, (value) => ctx.measureText(value).width);
    const lineHeight = size * 1.04;
    if (
      lines.length * lineHeight > maxHeight ||
      lines.some((line) => ctx.measureText(line).width > width)
    )
      continue;
    ctx.fillStyle = color;
    ctx.textBaseline = "top";
    lines.forEach((line, i) => {
      ctx.fillText(line, x, y + i * lineHeight);
    });
    return y + lines.length * lineHeight;
  }
  throw new Error("TEXT_TOO_LONG");
}

function renderAscii(image: HTMLImageElement, options: DesignToolOptions): DesignToolRenderResult {
  const source = imageSize(image);
  const font = "16px ui-monospace, SFMono-Regular, Menlo, monospace";
  const lineHeight = 19;
  const padding = 50;
  const measure = canvas(1, 1).context;
  measure.font = font;
  const cellWidth = Math.ceil(measure.measureText("M").width);
  let columns = Math.round(52 + Math.max(0, Math.min(100, options.density)) * 0.6);
  let rows = 1;
  const rowsFor = (count: number) =>
    Math.max(1, Math.round(((source.height / source.width) * count * cellWidth) / lineHeight));
  rows = rowsFor(columns);
  while (
    columns > 1 &&
    ((columns * cellWidth + padding * 2) * (rows * lineHeight + padding * 2) > 2_000_000 ||
      rows * lineHeight + padding * 2 > 8192)
  ) {
    columns--;
    rows = rowsFor(columns);
  }
  rows = Math.min(rows, Math.floor((8192 - padding * 2) / lineHeight));
  const sample = canvas(columns, rows);
  sample.context.fillStyle = "#fff";
  sample.context.fillRect(0, 0, columns, rows);
  sample.context.drawImage(image, 0, 0, columns, rows);
  const pixels = sample.context.getImageData(0, 0, columns, rows).data;
  const lines: string[] = [];
  for (let y = 0; y < rows; y++) {
    let line = "";
    for (let x = 0; x < columns; x++) {
      const i = (y * columns + x) * 4;
      const a = pixels[i + 3] / 255;
      const luminance =
        (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) * a + 255 * (1 - a);
      line +=
        ASCII_RAMP[
          Math.min(ASCII_RAMP.length - 1, Math.floor((luminance / 256) * ASCII_RAMP.length))
        ];
    }
    lines.push(line);
  }
  const colors = {
    ink: ["#f5f1e8", "#25221e"],
    amber: ["#17130d", "#ffc36a"],
    terminal: ["#091510", "#81f0a0"],
  }[options.palette];
  const result = canvas(columns * cellWidth + padding * 2, rows * lineHeight + padding * 2);
  result.context.fillStyle = colors[0];
  result.context.fillRect(0, 0, result.element.width, result.element.height);
  result.context.fillStyle = colors[1];
  result.context.font = font;
  result.context.textBaseline = "top";
  lines.forEach((line, i) => {
    result.context.fillText(line, padding, padding + i * lineHeight);
  });
  return { canvas: result.element, text: `${lines.join("\n")}\n` };
}

function renderDither(image: HTMLImageElement, options: DesignToolOptions): DesignToolRenderResult {
  const source = imageSize(image);
  const scale = Math.min(
    1,
    1200 / Math.max(source.width, source.height),
    Math.sqrt(1_440_000 / (source.width * source.height)),
  );
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  const pixelSize = 1 + Math.round((100 - Math.max(0, Math.min(100, options.density))) / 12);
  const sampleWidth = Math.max(1, Math.round(width / pixelSize));
  const sampleHeight = Math.max(1, Math.round(height / pixelSize));
  const sample = canvas(sampleWidth, sampleHeight);
  sample.context.fillStyle = "#fff";
  sample.context.fillRect(0, 0, sampleWidth, sampleHeight);
  sample.context.drawImage(image, 0, 0, sampleWidth, sampleHeight);
  const imageData = sample.context.getImageData(0, 0, sampleWidth, sampleHeight);
  const thresholded = ditherLuminance(
    imageData.data,
    sampleWidth,
    sampleHeight,
    options.ditherMode,
  );
  const colors = {
    ink: [
      [246, 243, 233],
      [26, 28, 29],
    ],
    amber: [
      [255, 223, 163],
      [65, 34, 23],
    ],
    terminal: [
      [177, 240, 190],
      [15, 39, 28],
    ],
  }[options.palette];
  for (let i = 0; i < thresholded.length; i++) {
    const color = colors[thresholded[i] === 255 ? 0 : 1];
    const p = i * 4;
    imageData.data[p] = color[0];
    imageData.data[p + 1] = color[1];
    imageData.data[p + 2] = color[2];
    imageData.data[p + 3] = 255;
  }
  sample.context.putImageData(imageData, 0, 0);
  const result = canvas(width, height);
  result.context.imageSmoothingEnabled = false;
  result.context.drawImage(sample.element, 0, 0, width, height);
  return { canvas: result.element };
}

function posterCanvas(ratio: DesignToolRatio) {
  const dimensions: Record<DesignToolRatio, [number, number]> = {
    "4:5": [960, 1200],
    "1:1": [960, 960],
    "9:16": [900, 1600],
  };
  const [width, height] = dimensions[ratio];
  const result = canvas(width, height);
  return { ...result, width, height };
}

function renderSwissPoster(
  image: HTMLImageElement,
  options: DesignToolOptions,
): DesignToolRenderResult {
  const result = posterCanvas(options.ratio);
  const { width, height } = result;
  const ctx = result.context;
  const margin = 58;
  const ink = "#171715";
  const red = "#e4482f";
  ctx.fillStyle = "#f4f1e8";
  ctx.fillRect(0, 0, width, height);
  const imageX = Math.round(width * 0.28);
  const imageY = Math.round(height * 0.12);
  const imageHeight = Math.round(height * 0.43);
  drawCover(ctx, image, imageX, imageY, width - imageX - margin, imageHeight);
  ctx.fillStyle = red;
  ctx.fillRect(margin, margin, 68, 9);
  ctx.fillRect(imageX - 18, imageY, 6, imageHeight);
  ctx.fillStyle = ink;
  ctx.font = "700 54px system-ui, sans-serif";
  ctx.textBaseline = "top";
  ctx.fillText("01", margin, imageY + 12);
  const titleY = imageY + imageHeight + Math.round(height * 0.035);
  const textWidth = width - margin * 2;
  const footerY = height - margin - 27;
  const subtitleY = height - margin - 117;
  const titleEnd = drawTextBlock(
    ctx,
    options.title,
    margin,
    titleY,
    textWidth * 0.91,
    subtitleY - titleY - 18,
    105,
    24,
    800,
    ink,
  );
  if (titleEnd > subtitleY - 18) throw new Error("TEXT_TOO_LONG");
  const subtitleEnd = drawTextBlock(
    ctx,
    options.subtitle,
    imageX,
    subtitleY,
    width - imageX - margin,
    footerY - subtitleY - 18,
    26,
    14,
    500,
    ink,
  );
  if (subtitleEnd > footerY - 18) throw new Error("TEXT_TOO_LONG");
  ctx.fillStyle = "#d4d0c5";
  ctx.fillRect(margin, footerY - 22, textWidth, 2);
  drawTextBlock(ctx, options.detail, margin, footerY, textWidth, 26, 17, 12, 700, red);
  return { canvas: result.element };
}

function renderBrutalistPoster(
  image: HTMLImageElement,
  options: DesignToolOptions,
): DesignToolRenderResult {
  const result = posterCanvas(options.ratio);
  const { width, height } = result;
  const ctx = result.context;
  const margin = 38;
  const acid = "#e7f044";
  const bandY = Math.round(height * 0.54);
  const bandHeight = Math.round(height * 0.25);
  const bandBottom = bandY + bandHeight;
  const footerY = height - margin - 27;
  ctx.fillStyle = "#171715";
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.filter = "grayscale(1) contrast(1.35)";
  drawCover(ctx, image, 0, 0, width, Math.round(height * 0.67));
  ctx.restore();
  ctx.fillStyle = "#e4482f";
  ctx.fillRect(width - margin - 18, 0, 18, bandY);
  ctx.fillStyle = acid;
  ctx.fillRect(0, bandY, width, bandHeight);
  drawTextBlock(
    ctx,
    options.title,
    margin,
    bandY + 18,
    width - margin * 2,
    bandHeight - 35,
    128,
    24,
    900,
    "#171715",
  );
  const subtitleY = bandBottom + 24;
  const subtitleEnd = drawTextBlock(
    ctx,
    options.subtitle,
    margin,
    subtitleY,
    width - margin * 2,
    footerY - subtitleY - 18,
    30,
    16,
    700,
    "#f5f0df",
  );
  if (subtitleEnd > footerY - 18) throw new Error("TEXT_TOO_LONG");
  ctx.fillStyle = "#57574d";
  ctx.fillRect(margin, footerY - 22, width - margin * 2, 2);
  drawTextBlock(ctx, options.detail, margin, footerY, width - margin * 2, 26, 17, 12, 700, acid);
  return { canvas: result.element };
}

export function renderDesignTool(
  image: HTMLImageElement,
  options: DesignToolOptions,
): DesignToolRenderResult {
  switch (options.kind) {
    case "ascii":
      return renderAscii(image, options);
    case "dither":
      return renderDither(image, options);
    case "swiss":
      return renderSwissPoster(image, options);
    case "brutalist":
      return renderBrutalistPoster(image, options);
  }
}
