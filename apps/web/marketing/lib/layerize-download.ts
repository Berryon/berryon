import type { EditableLayer } from "@repo/shared";
import { marketingAssetUrl } from "./marketing-assets";

export type DownloadableLayer = {
  bbox?: { x: number; y: number; w: number; h: number };
  canvasSize?: { width: number; height: number };
  description?: string;
  editable?: EditableLayer;
  height?: number;
  hidden?: boolean;
  imageFit?: {
    fit: "cover" | "contain";
    positionX: "left" | "center" | "right";
    positionY: "top" | "center" | "bottom";
  };
  imageStyle?: Extract<EditableLayer, { kind: "vector" }>;
  index: number;
  layoutBounds?: { x: number; y: number; width: number; height: number };
  mediaId?: string;
  name?: string;
  pairId?: string;
  textMode?: "svg" | "font";
  type: "background" | "subject";
  url: string;
  width?: number;
  zOrder?: number;
};

function triggerBlobDownload(blob: Blob, fileName: string) {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

function layerSize(layer: DownloadableLayer) {
  if (layer.layoutBounds)
    return { width: layer.layoutBounds.width, height: layer.layoutBounds.height };
  if (layer.bbox && layer.canvasSize)
    return {
      width: layer.bbox.w * layer.canvasSize.width,
      height: layer.bbox.h * layer.canvasSize.height,
    };
  return { width: layer.width ?? 1, height: layer.height ?? 1 };
}

function createLayerCanvas(layer: DownloadableLayer) {
  const size = layerSize(layer);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(size.width));
  canvas.height = Math.max(1, Math.round(size.height));
  return canvas;
}

function roundedRect(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  radius: number,
  inset = 0,
) {
  const innerWidth = Math.max(0, width - inset * 2);
  const innerHeight = Math.max(0, height - inset * 2);
  const r = Math.max(0, Math.min(radius - inset, innerWidth / 2, innerHeight / 2));
  context.beginPath();
  context.roundRect(inset, inset, innerWidth, innerHeight, r);
}

function vectorFill(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  editable: Extract<EditableLayer, { kind: "vector" }>,
) {
  if (!editable.gradient) return editable.color;
  if (editable.gradient.kind === "radial") {
    const gradient = context.createRadialGradient(
      width / 2,
      height / 2,
      0,
      width / 2,
      height / 2,
      Math.hypot(width, height) / 2,
    );
    for (const stop of editable.gradient.stops) gradient.addColorStop(stop.offset, stop.color);
    return gradient;
  }
  const radians = (editable.gradient.angle * Math.PI) / 180;
  const x = Math.sin(radians) * width;
  const y = -Math.cos(radians) * height;
  const gradient = context.createLinearGradient(
    (width - x) / 2,
    (height - y) / 2,
    (width + x) / 2,
    (height + y) / 2,
  );
  for (const stop of editable.gradient.stops) gradient.addColorStop(stop.offset, stop.color);
  return gradient;
}

function renderVector(
  canvas: HTMLCanvasElement,
  editable: Extract<EditableLayer, { kind: "vector" }>,
) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  if (editable.shadow && !editable.shadow.inset) {
    context.shadowOffsetX = editable.shadow.x;
    context.shadowOffsetY = editable.shadow.y;
    context.shadowBlur = editable.shadow.blur;
    context.shadowColor = editable.shadow.color;
  }
  // ponytail: Canvas has no inset shadow; preserve it in layers.json for later vector export.
  roundedRect(context, canvas.width, canvas.height, editable.borderRadius);
  context.fillStyle = vectorFill(context, canvas.width, canvas.height, editable);
  context.fill();
  strokeVectorBorder(context, canvas.width, canvas.height, editable);
}

function strokeVectorBorder(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  editable: Extract<EditableLayer, { kind: "vector" }>,
) {
  if (editable.borderWidth <= 0) return;
  context.lineWidth = editable.borderWidth;
  context.strokeStyle = editable.borderColor;
  roundedRect(context, width, height, editable.borderRadius, editable.borderWidth / 2);
  context.stroke();
}

export function getEffectiveLayerTextAlign(
  editable: Pick<Extract<EditableLayer, { kind: "text" }>, "alignX" | "textAlign">,
) {
  if (editable.textAlign === "left" && editable.alignX !== "flex-start")
    return editable.alignX === "center" ? "center" : "right";
  return editable.textAlign;
}

function renderText(canvas: HTMLCanvasElement, editable: Extract<EditableLayer, { kind: "text" }>) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  context.fillStyle = editable.color;
  context.font = `${editable.italic ? "italic " : ""}${editable.fontWeight} ${editable.fontSize}px ${editable.fontFamily}`;
  context.textBaseline = "top";
  const textAlign = getEffectiveLayerTextAlign(editable);
  context.textAlign = textAlign;
  const x =
    editable.alignX === "center"
      ? canvas.width / 2
      : editable.alignX === "flex-end"
        ? canvas.width
        : 0;
  const text = editable.uppercase ? editable.text.toUpperCase() : editable.text;
  const paragraphs = text.split("\n");
  const lines = editable.noWrap
    ? paragraphs
    : paragraphs.flatMap((paragraph) => {
        const words = paragraph.split(/\s+/);
        const wrapped: string[] = [];
        let line = "";
        for (const word of words) {
          const candidate = line ? `${line} ${word}` : word;
          if (line && context.measureText(candidate).width > canvas.width) {
            wrapped.push(line);
            line = word;
          } else line = candidate;
        }
        wrapped.push(line);
        return wrapped;
      });
  const lineHeight = editable.fontSize * editable.lineHeight;
  const blockHeight = lines.length * lineHeight;
  const y =
    editable.alignY === "center"
      ? (canvas.height - blockHeight) / 2
      : editable.alignY === "flex-end"
        ? canvas.height - blockHeight
        : 0;
  lines.forEach((line, index) => {
    if (!editable.letterSpacing) context.fillText(line, x, y + index * lineHeight);
    else {
      const widths = [...line].map(
        (character) => context.measureText(character).width + editable.letterSpacing,
      );
      const total = widths.reduce((sum, width) => sum + width, 0);
      let cursor = textAlign === "center" ? x - total / 2 : textAlign === "right" ? x - total : x;
      [...line].forEach((character, characterIndex) => {
        context.save();
        context.textAlign = "left";
        context.fillText(character, cursor, y + index * lineHeight);
        context.restore();
        cursor += widths[characterIndex] ?? 0;
      });
    }
  });
  if (editable.underline) {
    context.fillRect(0, Math.min(canvas.height - 1, y + blockHeight - 2), canvas.width, 1);
  }
}

function canvasBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("PNG export failed"))),
      "image/png",
    );
  });
}

export async function renderLayerPng(layer: DownloadableLayer) {
  const canvas = createLayerCanvas(layer);
  if (layer.editable?.kind === "text" && layer.textMode !== "svg")
    renderText(canvas, layer.editable);
  else if (layer.editable?.kind === "vector") renderVector(canvas, layer.editable);
  else {
    const response = await fetch(marketingAssetUrl(layer.url));
    if (!response.ok) throw new Error(`Layer download failed (${response.status})`);
    const bitmap = await createImageBitmap(await response.blob());
    const context = canvas.getContext("2d");
    if (context) {
      if (layer.imageStyle) renderVector(canvas, layer.imageStyle);
      const fit = layer.imageFit?.fit ?? "contain";
      const scale =
        fit === "cover"
          ? Math.max(canvas.width / bitmap.width, canvas.height / bitmap.height)
          : Math.min(canvas.width / bitmap.width, canvas.height / bitmap.height);
      const width = bitmap.width * scale;
      const height = bitmap.height * scale;
      const x =
        layer.imageFit?.positionX === "left"
          ? 0
          : layer.imageFit?.positionX === "right"
            ? canvas.width - width
            : (canvas.width - width) / 2;
      const y =
        layer.imageFit?.positionY === "top"
          ? 0
          : layer.imageFit?.positionY === "bottom"
            ? canvas.height - height
            : (canvas.height - height) / 2;
      context.save();
      if (layer.imageStyle) {
        roundedRect(context, canvas.width, canvas.height, layer.imageStyle.borderRadius);
        context.clip();
      }
      context.drawImage(bitmap, x, y, width, height);
      context.restore();
      if (layer.imageStyle)
        strokeVectorBorder(context, canvas.width, canvas.height, layer.imageStyle);
    }
    bitmap.close();
  }
  return canvasBlob(canvas);
}

export function getLayerFileName(layer: Pick<DownloadableLayer, "index" | "name" | "type">) {
  const fallback = layer.type === "background" ? "background" : `layer-${layer.index}`;
  const baseName = (layer.name?.trim() || fallback)
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .toLowerCase();
  return `${String(layer.index + 1).padStart(2, "0")}-${baseName || fallback}.png`;
}

export function buildLayerArchiveManifest(layers: DownloadableLayer[], model = "Layerize") {
  return {
    version: 1,
    model,
    layerCount: layers.length,
    layers: layers.map(({ url: _url, ...layer }) => ({
      ...layer,
      fileName: getLayerFileName(layer),
    })),
  };
}

export async function downloadLayerFile(layer: DownloadableLayer) {
  triggerBlobDownload(await renderLayerPng(layer), getLayerFileName(layer));
}

export async function downloadLayerArchive(
  layers: DownloadableLayer[],
  { model = "Layerize" }: { model?: string } = {},
) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  let failedCount = 0;
  await Promise.all(
    layers.map(async (layer) => {
      try {
        zip.file(getLayerFileName(layer), await renderLayerPng(layer));
      } catch {
        failedCount += 1;
      }
    }),
  );
  const downloadedLayers = layers.length - failedCount;
  if (downloadedLayers === 0) throw new Error("No layers could be downloaded");
  zip.file("layers.json", JSON.stringify(buildLayerArchiveManifest(layers, model), null, 2));
  triggerBlobDownload(await zip.generateAsync({ type: "blob" }), "berryon-layerize-layers.zip");
  return { downloadedLayers, failedCount };
}
