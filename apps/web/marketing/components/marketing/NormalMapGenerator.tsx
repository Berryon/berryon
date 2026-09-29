import { DownloadSimple, ImageSquare } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { loadCdnImage } from "@/lib/cdn-image";
import type { NormalMapCopy } from "../../data/locales/normal-map";
import {
  canvasToBlob,
  downloadBlob,
  type LoadedImageFile,
  loadImageFile,
} from "../../lib/image-tools";
import { drawNormalMap, type NormalMapOptions } from "../../lib/normal-map";

const maxPixels = 2_000_000;

function releaseImage(image: LoadedImageFile | null) {
  if (image?.objectUrl.startsWith("blob:")) URL.revokeObjectURL(image.objectUrl);
}

function outputSize(image: LoadedImageFile) {
  if (image.width * image.height <= maxPixels) return { width: image.width, height: image.height };
  const scale = Math.sqrt(maxPixels / (image.width * image.height));
  return { width: Math.round(image.width * scale), height: Math.round(image.height * scale) };
}

function drawShadedPreview(normal: HTMLCanvasElement, shaded: HTMLCanvasElement) {
  shaded.width = normal.width;
  shaded.height = normal.height;
  const source = normal.getContext("2d")?.getImageData(0, 0, normal.width, normal.height);
  const target = shaded.getContext("2d");
  if (!source || !target) return;
  const frame = target.createImageData(normal.width, normal.height);
  const light = [0.45, -0.55, 0.7];
  for (let index = 0; index < source.data.length; index += 4) {
    const x = (source.data[index] / 255) * 2 - 1;
    const y = (source.data[index + 1] / 255) * 2 - 1;
    const z = (source.data[index + 2] / 255) * 2 - 1;
    const brightness = Math.max(0.12, x * light[0] + y * light[1] + z * light[2]);
    const shade = Math.round(brightness * 255);
    frame.data[index] = shade;
    frame.data[index + 1] = shade;
    frame.data[index + 2] = shade;
    frame.data[index + 3] = 255;
  }
  target.putImageData(frame, 0, 0);
}

export function NormalMapGenerator({
  copy,
  examples,
}: {
  copy: NormalMapCopy;
  examples: readonly { label: string; result: string; src: string }[];
}) {
  const [image, setImage] = useState<LoadedImageFile | null>(null);
  const [error, setError] = useState<"invalid" | "error" | null>(null);
  const [settings, setSettings] = useState<NormalMapOptions>({
    strength: 0.012,
    blur: 0,
    invertX: false,
    invertY: false,
  });
  const normalCanvas = useRef<HTMLCanvasElement>(null);
  const shadedCanvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => releaseImage(image), [image]);

  useEffect(() => {
    if (!image || !normalCanvas.current || !shadedCanvas.current) return;
    try {
      const size = outputSize(image);
      drawNormalMap(normalCanvas.current, image.image, size.width, size.height, settings);
      drawShadedPreview(normalCanvas.current, shadedCanvas.current);
      setError(null);
    } catch {
      setError("error");
    }
  }, [image, settings]);

  async function selectImage(file: File | undefined) {
    if (!file) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 20 * 1024 * 1024
    ) {
      setError("invalid");
      return;
    }
    try {
      const next = await loadImageFile(file);
      if (!next.width || !next.height) throw new Error("EMPTY_IMAGE");
      setImage((current) => {
        releaseImage(current);
        return next;
      });
    } catch {
      setError("error");
    }
  }

  function selectExample(src: string) {
    const nextImage = loadCdnImage(src);
    nextImage.onload = () => {
      setImage((current) => {
        releaseImage(current);
        return {
          image: nextImage,
          objectUrl: src,
          width: nextImage.naturalWidth,
          height: nextImage.naturalHeight,
        };
      });
      setError(null);
    };
    nextImage.onerror = () => setError("error");
  }

  async function download() {
    if (!normalCanvas.current || !image) return;
    try {
      downloadBlob(await canvasToBlob(normalCanvas.current, "image/png"), "normal-map.png");
    } catch {
      setError("error");
    }
  }

  const updateSetting = <Key extends keyof NormalMapOptions>(
    key: Key,
    value: NormalMapOptions[Key],
  ) => setSettings((current) => ({ ...current, [key]: value }));

  return (
    <section
      id="generator"
      aria-labelledby="generator-title"
      className="scroll-mt-24 border-y border-border py-12"
    >
      <div className="grid items-start gap-8 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <div className="space-y-5">
          <div>
            <h2 id="generator-title" className="font-serif text-3xl">
              {copy.editorTitle}
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">{copy.editorBody}</p>
          </div>
          <label className="flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/40 p-4 text-center focus-within:ring-2 focus-within:ring-ring">
            <ImageSquare aria-hidden className="size-8 text-muted-foreground" />
            <span className="mt-3 text-sm font-medium">{image ? copy.replace : copy.upload}</span>
            <span className="mt-1 text-xs text-muted-foreground">{copy.fileHint}</span>
            <input
              accept="image/png,image/jpeg,image/webp"
              aria-label={copy.upload}
              className="sr-only"
              type="file"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                void selectImage(file);
              }}
            />
          </label>
          <div>
            <p className="mb-2 font-medium text-sm">{copy.examples}</p>
            <div className="grid grid-cols-3 gap-2">
              {examples.map((example) => (
                <button
                  className="overflow-hidden rounded-lg border border-border text-left focus-visible:outline-2 focus-visible:outline-ring"
                  key={example.src}
                  onClick={() => selectExample(example.src)}
                  title={example.label}
                  type="button"
                >
                  <span className="grid grid-cols-2">
                    <CdnImage
                      alt={example.label}
                      className="aspect-square w-full object-cover"
                      height={900}
                      loading="lazy"
                      src={example.src}
                      width={900}
                    />
                    <CdnImage
                      alt=""
                      aria-hidden="true"
                      className="aspect-square w-full object-cover"
                      height={900}
                      loading="lazy"
                      src={example.result}
                      width={900}
                    />
                  </span>
                </button>
              ))}
            </div>
          </div>
          <label className="grid gap-2 text-sm">
            <span className="font-medium">
              {copy.strength} · {settings.strength.toFixed(3)}
            </span>
            <input
              aria-describedby="normal-map-strength-hint"
              className="accent-primary"
              max="0.05"
              min="0.001"
              step="0.001"
              type="range"
              value={settings.strength}
              onChange={(event) => updateSetting("strength", Number(event.currentTarget.value))}
            />
            <span id="normal-map-strength-hint" className="text-xs text-muted-foreground">
              {copy.strengthHint}
            </span>
          </label>
          <label className="grid gap-2 text-sm">
            <span className="font-medium">
              {copy.blur} · {settings.blur}
            </span>
            <input
              aria-describedby="normal-map-blur-hint"
              className="accent-primary"
              max="4"
              min="0"
              step="1"
              type="range"
              value={settings.blur}
              onChange={(event) => updateSetting("blur", Number(event.currentTarget.value))}
            />
            <span id="normal-map-blur-hint" className="text-xs text-muted-foreground">
              {copy.blurHint}
            </span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            {(["invertX", "invertY"] as const).map((axis) => (
              <div
                key={axis}
                className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2 text-sm"
              >
                <span id={`normal-map-${axis}`} className="font-medium">
                  {axis === "invertX" ? copy.invertX : copy.invertY}
                </span>
                <Switch
                  checked={settings[axis]}
                  aria-labelledby={`normal-map-${axis}`}
                  aria-describedby={`normal-map-${axis}-hint`}
                  onCheckedChange={(checked) => updateSetting(axis, checked)}
                />
              </div>
            ))}
          </div>
          <p className="text-xs leading-5 text-muted-foreground">
            <span id="normal-map-invertX-hint" className="block">
              {copy.invertX}: {copy.invertXHint}
            </span>
            <span id="normal-map-invertY-hint" className="block">
              {copy.invertY}: {copy.invertYHint}
            </span>
          </p>
          <Button className="w-full" disabled={!image} onClick={() => void download()}>
            <DownloadSimple aria-hidden />
            {copy.download}
          </Button>
          <p className="text-xs leading-5 text-muted-foreground">{copy.outputLimit}</p>
          <p className="text-xs leading-5 text-muted-foreground">{copy.privacy}</p>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {copy[error]}
            </p>
          ) : null}
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          {[
            { title: copy.source, canvas: null },
            { title: copy.normal, canvas: normalCanvas },
            { title: copy.shaded, canvas: shadedCanvas },
          ].map(({ title, canvas }) => (
            <figure key={title} className="min-w-0">
              <figcaption className="mb-2 text-sm font-medium">{title}</figcaption>
              <div className="aspect-square overflow-hidden rounded-xl border border-border bg-muted/40">
                {image ? (
                  canvas ? (
                    <canvas
                      ref={canvas}
                      className="h-full w-full object-contain [image-rendering:auto]"
                    />
                  ) : (
                    <CdnImage
                      alt=""
                      className="h-full w-full object-contain"
                      src={image.objectUrl}
                    />
                  )
                ) : (
                  <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
                    {copy.empty}
                  </div>
                )}
              </div>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
