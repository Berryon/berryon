import { useEffect, useRef, useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { loadCdnImage } from "@/lib/cdn-image";

const previewEdge = 360;
const lightZ = 0.48;

function loadImage(src: string) {
  const image = loadCdnImage(src);
  return new Promise<HTMLImageElement>((resolve, reject) => {
    if (image.complete && image.naturalWidth) {
      resolve(image);
      return;
    }
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("NORMAL_MAP_PREVIEW_IMAGE"));
  });
}

function paintLit(
  context: CanvasRenderingContext2D,
  albedo: ImageData,
  normal: ImageData,
  lightX: number,
  lightY: number,
) {
  const length = Math.hypot(lightX, lightY, lightZ) || 1;
  const lx = lightX / length;
  const ly = lightY / length;
  const lz = lightZ / length;
  const frame = context.createImageData(previewEdge, previewEdge);
  const albedoPixels = albedo.data;
  const normalPixels = normal.data;
  const output = frame.data;
  for (let index = 0; index < output.length; index += 4) {
    const nx = ((normalPixels[index] ?? 128) / 255) * 2 - 1;
    const ny = ((normalPixels[index + 1] ?? 128) / 255) * 2 - 1;
    const nz = ((normalPixels[index + 2] ?? 255) / 255) * 2 - 1;
    const normalLength = Math.hypot(nx, ny, nz) || 1;
    const ndotl = Math.max(
      0,
      (nx / normalLength) * lx + (ny / normalLength) * ly + (nz / normalLength) * lz,
    );
    const lit = 0.16 + 0.95 * ndotl;
    output[index] = Math.max(0, Math.min(255, Math.round((albedoPixels[index] ?? 0) * lit)));
    output[index + 1] = Math.max(
      0,
      Math.min(255, Math.round((albedoPixels[index + 1] ?? 0) * lit)),
    );
    output[index + 2] = Math.max(
      0,
      Math.min(255, Math.round((albedoPixels[index + 2] ?? 0) * lit)),
    );
    output[index + 3] = 255;
  }
  context.putImageData(frame, 0, 0);
}

export function NormalMapLitPreview({
  albedo,
  alt,
  fallback,
  height,
  hint,
  normal,
  width,
}: {
  albedo: string;
  alt: string;
  fallback: string;
  height: number;
  hint: string;
  normal: string;
  width: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const samples = useRef<{ albedo: ImageData; normal: ImageData } | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !context) return;
    let cancelled = false;
    void Promise.all([loadImage(albedo), loadImage(normal)])
      .then(([albedoImage, normalImage]) => {
        if (cancelled) return;
        canvas.width = previewEdge;
        canvas.height = previewEdge;
        context.drawImage(albedoImage, 0, 0, previewEdge, previewEdge);
        const albedoData = context.getImageData(0, 0, previewEdge, previewEdge);
        context.drawImage(normalImage, 0, 0, previewEdge, previewEdge);
        samples.current = {
          albedo: albedoData,
          normal: context.getImageData(0, 0, previewEdge, previewEdge),
        };
      })
      .catch(() => {
        samples.current = null;
      });
    return () => {
      cancelled = true;
    };
  }, [albedo, normal]);

  function moveLight(event: React.PointerEvent<HTMLElement>) {
    const context = canvasRef.current?.getContext("2d");
    const pair = samples.current;
    if (!context || !pair) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width - 0.5) * 1.6;
    const y = ((event.clientY - rect.top) / rect.height - 0.5) * 1.6;
    paintLit(context, pair.albedo, pair.normal, x, y);
    if (!live) setLive(true);
  }

  const stillClass = live
    ? "invisible aspect-square w-full object-cover"
    : "aspect-square w-full object-cover";
  const canvasClass = live ? "absolute inset-0 h-full w-full touch-none" : "hidden";

  return (
    <div
      className="relative cursor-crosshair touch-none"
      onPointerDown={moveLight}
      onPointerMove={(event) => {
        if (event.buttons > 0) moveLight(event);
      }}
    >
      <CdnImage
        alt={live ? "" : alt}
        aria-hidden={live || undefined}
        className={stillClass}
        height={height}
        src={fallback}
        width={width}
      />
      <canvas aria-label={hint} className={canvasClass} ref={canvasRef} />
    </div>
  );
}
