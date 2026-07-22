import { loadCdnImage } from "@/lib/cdn-image";
import type { ImageAnnotation } from "./annotation-edit-types";

interface AreaGuideCommand {
  kind: "area";
  label: string;
  color: string;
  x: number;
  y: number;
  w: number;
  h: number;
  lineWidth: number;
}

interface PointGuideCommand {
  kind: "point";
  label: string;
  color: string;
  x: number;
  y: number;
  radius: number;
  lineWidth: number;
}

type AnnotationGuideCommand = AreaGuideCommand | PointGuideCommand;

interface GuideImage {
  naturalWidth: number;
  naturalHeight: number;
}

interface GuideContext {
  strokeStyle: string | CanvasGradient | CanvasPattern;
  fillStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  font: string;
  textBaseline: CanvasTextBaseline;
  drawImage: (...args: unknown[]) => void;
  strokeRect: (x: number, y: number, w: number, h: number) => void;
  fillRect: (x: number, y: number, w: number, h: number) => void;
  beginPath: () => void;
  arc: (x: number, y: number, radius: number, start: number, end: number) => void;
  stroke: () => void;
  fill: () => void;
  measureText: (text: string) => { width: number };
  fillText: (text: string, x: number, y: number) => void;
}

interface GuideCanvas {
  getContext: () => GuideContext | null;
  toBlob: (type: "image/webp" | "image/png", quality?: number) => Promise<Blob | null>;
}

export interface AnnotationGuideRendererDeps {
  loadImage: (src: string) => Promise<GuideImage>;
  createCanvas: (width: number, height: number) => GuideCanvas;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function buildAnnotationGuideCommands(
  annotations: readonly ImageAnnotation[],
  width: number,
  height: number,
): AnnotationGuideCommand[] {
  const shortestEdge = Math.min(width, height);
  const lineWidth = Math.round(clamp(shortestEdge * 0.008, 4, 18));
  const pointRadius = Math.round(clamp(shortestEdge * 0.018, 10, 36));

  return annotations.map((annotation) => {
    if (annotation.kind === "area") {
      return {
        kind: "area",
        label: annotation.label,
        color: annotation.color,
        x: Math.round(annotation.rect.x * width),
        y: Math.round(annotation.rect.y * height),
        w: Math.round(annotation.rect.w * width),
        h: Math.round(annotation.rect.h * height),
        lineWidth,
      };
    }
    return {
      kind: "point",
      label: annotation.label,
      color: annotation.color,
      x: Math.round(annotation.point.x * width),
      y: Math.round(annotation.point.y * height),
      radius: pointRadius,
      lineWidth,
    };
  });
}

function drawLabel(ctx: GuideContext, command: AnnotationGuideCommand, imageHeight: number) {
  const fontSize = Math.round(clamp(imageHeight * 0.025, 18, 48));
  const paddingX = Math.round(fontSize * 0.5);
  const labelHeight = Math.round(fontSize * 1.5);
  ctx.font = `600 ${fontSize}px sans-serif`;
  ctx.textBaseline = "middle";
  const labelWidth = Math.ceil(ctx.measureText(command.label).width + paddingX * 2);
  const anchorX = command.kind === "area" ? command.x : command.x + command.radius;
  const anchorY = command.kind === "area" ? command.y : command.y - command.radius;
  const labelX = Math.max(0, anchorX);
  const labelY = Math.max(0, anchorY - labelHeight);
  ctx.fillStyle = "rgba(0, 0, 0, 0.82)";
  ctx.fillRect(labelX, labelY, labelWidth, labelHeight);
  ctx.fillStyle = command.color;
  ctx.fillText(command.label, labelX + paddingX, labelY + labelHeight / 2);
}

function drawGuideCommand(ctx: GuideContext, command: AnnotationGuideCommand, imageHeight: number) {
  ctx.lineWidth = command.lineWidth;
  ctx.strokeStyle = command.color;
  ctx.fillStyle = `${command.color}18`;

  if (command.kind === "area") {
    ctx.fillRect(command.x, command.y, command.w, command.h);
    ctx.strokeRect(command.x, command.y, command.w, command.h);
  } else {
    ctx.beginPath();
    ctx.arc(command.x, command.y, command.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  drawLabel(ctx, command, imageHeight);
}

const browserDeps: AnnotationGuideRendererDeps = {
  loadImage: (src) =>
    new Promise((resolve, reject) => {
      const image = loadCdnImage(src);
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Unable to load source image for annotation guide"));
    }),
  createCanvas: (width, height) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return {
      getContext: () => canvas.getContext("2d") as GuideContext | null,
      toBlob: (type, quality) =>
        new Promise((resolve) => {
          canvas.toBlob(resolve, type, quality);
        }),
    };
  },
};

async function encodeAnnotationGuide(canvas: GuideCanvas): Promise<File> {
  try {
    const webpBlob = await canvas.toBlob("image/webp", 0.9);
    if (webpBlob?.type === "image/webp") {
      return new File([webpBlob], "seedream-annotation-guide.webp", { type: "image/webp" });
    }
  } catch {
    // Some browsers can throw instead of returning null when WebP encoding is unavailable.
  }

  const pngBlob = await canvas.toBlob("image/png");
  if (!pngBlob) throw new Error("Unable to encode annotation guide");
  return new File([pngBlob], "seedream-annotation-guide.png", { type: "image/png" });
}

export async function renderAnnotationGuideFile(
  input: { imageSrc: string; annotations: readonly ImageAnnotation[] },
  deps: AnnotationGuideRendererDeps = browserDeps,
): Promise<File> {
  const image = await deps.loadImage(input.imageSrc);
  const canvas = deps.createCanvas(image.naturalWidth, image.naturalHeight);
  const ctx = canvas.getContext();
  if (!ctx) throw new Error("Unable to create annotation guide canvas");

  ctx.drawImage(image, 0, 0, image.naturalWidth, image.naturalHeight);
  const commands = buildAnnotationGuideCommands(
    input.annotations,
    image.naturalWidth,
    image.naturalHeight,
  );
  for (const command of commands) drawGuideCommand(ctx, command, image.naturalHeight);

  return encodeAnnotationGuide(canvas);
}
